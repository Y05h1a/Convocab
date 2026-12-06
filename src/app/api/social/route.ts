import { clerkClient } from "@clerk/nextjs/server";
import { preferenceCollection } from "@/lib/account-preferences";
import { randomUUID } from "node:crypto";
import { database, collections, publicDoc } from "@/lib/db";
import {
  handle,
  owner,
  sameOrigin,
  jsonBody,
  HttpError,
  limited,
} from "@/lib/http";
import {
  socialAction,
  relationId,
  composeVocabulary,
  type SocialMessage,
  type SocialRelation,
  type SocialRequest,
} from "@/lib/social";
export const runtime = "nodejs";
type Profile = {
  _id: string;
  code: string;
  name: string;
  username?: string;
  contacts: string[];
};
type Message = SocialMessage & { _id: string };
async function storage(userId: string) {
  const db = await database();
  const profiles = db.collection<Profile>("socialProfiles");
  const existing = await profiles.findOne({ _id: userId });
  let initialName = "Mandarin learner";
  let username = existing?.username || "";
  if (!existing || existing.username === undefined) {
    const user = await (await clerkClient()).users.getUser(userId);
    username = user.username || "";
    initialName =
      user.username ||
      [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      initialName;
  }
  await profiles.updateOne(
    { _id: userId },
    {
      $set: { username },
      $setOnInsert: {
        code: randomUUID(),
        name: initialName,
        contacts: [],
      },
    },
    { upsert: true },
  );
  return {
    profiles,
    relations: db.collection<SocialRelation>("socialRelations"),
    messages: db.collection<Message>("socialMessages"),
    me: (await profiles.findOne({ _id: userId }))!,
  };
}
export const GET = () =>
  handle(async () => {
    const userId = await owner();
    const { profiles, messages, relations, me } = await storage(userId);
    const links = await relations.find({ participants: userId }).toArray();
    const peers = await profiles
      .find({
        _id: {
          $in: links.flatMap((link) =>
            link.participants.filter((id) => id !== userId),
          ),
        },
      })
      .toArray();
    const missingUsernames = peers.filter(
      (peer) => peer.username === undefined,
    );
    if (missingUsernames.length) {
      const client = await clerkClient();
      for (let offset = 0; offset < missingUsernames.length; offset += 100) {
        const users = await client.users.getUserList({
          userId: missingUsernames
            .slice(offset, offset + 100)
            .map((peer) => peer._id),
          limit: 100,
        });
        await Promise.all(
          users.data.map(async (user) => {
            const peer = peers.find((peer) => peer._id === user.id);
            if (!peer) return;
            peer.username = user.username || "";
            await profiles.updateOne(
              { _id: user.id },
              { $set: { username: peer.username } },
            );
          }),
        );
      }
    }
    const names = await (
      await preferenceCollection()
    )
      .find(
        { _id: { $in: [userId, ...peers.map((p) => p._id)] } },
        { projection: { name: 1 } },
      )
      .toArray();
    const nameMap = new Map(names.map((p) => [p._id, p.name]));
    const peerMap = new Map(
      peers.map((p) => [
        p._id,
        { id: p._id, name: nameMap.get(p._id) || p.name, username: p.username },
      ]),
    );
    const contacts = links
      .filter((link) => link.chat?.status === "accepted")
      .flatMap((link) => {
        const peer = peerMap.get(
          link.participants.find((id) => id !== userId)!,
        );
        return peer ? [peer] : [];
      });
    const friends = links
      .filter((link) => link.friend?.status === "accepted")
      .flatMap((link) => {
        const peer = peerMap.get(
          link.participants.find((id) => id !== userId)!,
        );
        return peer ? [peer] : [];
      });
    const requests: SocialRequest[] = links.flatMap((link) => {
      const peer = peerMap.get(link.participants.find((id) => id !== userId)!);
      if (!peer) return [];
      return (["chat", "friend"] as const).flatMap((kind) => {
        const consent = link[kind];
        return consent && consent.status !== "accepted"
          ? [{ id: link._id, kind, ...consent, peer }]
          : [];
      });
    });
    const history = await messages
      .find({ participants: userId, word: { $exists: false } })
      .sort({ createdAt: -1, _id: -1 })
      .limit(300)
      .toArray();
    return Response.json(
      {
        me: {
          id: userId,
          name: nameMap.get(userId) || me.name,
          username: me.username,
        },
        contacts,
        friends,
        requests,
        messages: history.reverse().map(({ _id, ...m }) => m),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
export const POST = (request: Request) =>
  handle(async () => {
    sameOrigin(request);
    const userId = await owner();
    const input = socialAction.parse(await jsonBody(request));
    await limited(userId, "social", 500);
    const { profiles, messages, relations } = await storage(userId);
    if (input.action === "profile") {
      await profiles.updateOne({ _id: userId }, { $set: { name: input.name } });
    } else if (input.action === "connect") {
      await limited(userId, "social-connect", 30);
      const identifier = input.identifier.replace(/^@/, "").toLowerCase();
      const email = identifier.includes("@");
      const client = await clerkClient();
      const result = await client.users.getUserList({
        ...(email
          ? { emailAddress: [identifier] }
          : { username: [identifier] }),
        limit: 100,
      });
      const matches = result.data.filter(
        (user) =>
          !user.banned &&
          !user.locked &&
          (email
            ? user.emailAddresses.some(
                (address) =>
                  address.emailAddress.toLowerCase() === identifier &&
                  address.verification?.status === "verified",
              )
            : user.username?.toLowerCase() === identifier),
      );
      if (matches.length !== 1)
        throw new HttpError(
          404,
          "No user found. Check the full username or email address.",
        );
      const peer = matches[0];
      if (peer.id === userId)
        throw new HttpError(
          400,
          "Enter another user’s username or email address.",
        );
      await profiles.updateOne(
        { _id: peer.id },
        {
          $set: { username: peer.username || "" },
          $setOnInsert: {
            code: randomUUID(),
            name:
              peer.username ||
              [peer.firstName, peer.lastName].filter(Boolean).join(" ") ||
              "Mandarin learner",
          },
        },
        { upsert: true },
      );
      const id = relationId(userId, peer.id);
      // A single pair document keeps requests idempotent and acceptance atomic.
      try {
        await relations.updateOne(
          { _id: id },
          { $setOnInsert: { participants: [userId, peer.id] } },
          { upsert: true },
        );
      } catch (error) {
        if (!(
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === 11000
        ))
          throw error;
      }
      await relations.updateOne(
        { _id: id, [input.kind]: { $exists: false } },
        { $set: { [input.kind]: { from: userId, status: "pending" } } },
      );
      const link = (await relations.findOne({ _id: id }))!;
      return Response.json({
        contactId: peer.id,
        status: link[input.kind]!.status,
      });
    } else if (input.action === "open-chat") {
      const result = await relations.updateOne(
        {
          _id: relationId(userId, input.recipient),
          participants: userId,
          "friend.status": "accepted",
        },
        { $set: { chat: { from: userId, status: "accepted" } } },
      );
      if (!result.matchedCount)
        throw new HttpError(
          403,
          "Accept a friend request before opening a chat directly.",
        );
    } else if (input.action === "respond") {
      const result = await relations.updateOne(
        {
          _id: input.requestId,
          participants: userId,
          [input.kind + ".status"]: "pending",
          [input.kind + ".from"]: { $ne: userId },
        },
        {
          $set: {
            [input.kind + ".status"]: input.accept ? "accepted" : "declined",
          },
        },
      );
      if (!result.matchedCount)
        throw new HttpError(404, "This request is no longer available.");
    } else if (input.action === "send") {
      const link = await relations.findOne({
        _id: relationId(userId, input.recipient),
        participants: userId,
        "chat.status": "accepted",
      });
      if (!link)
        throw new HttpError(
          403,
          "The recipient must accept your chat request before you can send messages.",
        );
      const { words } = await collections();
      const word = input.wordId
        ? await words.findOne({ userId, id: input.wordId })
        : null;
      if (input.wordId && !word)
        throw new HttpError(404, "That word is no longer in your bank.");
      let text = input.text;
      if (input.mode === "vocabulary") {
        const ids = [
          ...new Set(
            input.tokens!.filter((t) => t.kind === "word").map((t) => t.id),
          ),
        ];
        const saved = await words.find({ userId, id: { $in: ids } }).toArray();
        try {
          text = composeVocabulary(input.tokens!, saved);
        } catch {
          throw new HttpError(
            400,
            "A selected word is no longer in your bank. Remove it and try again.",
          );
        }
        if (text.length > 2000)
          throw new HttpError(
            400,
            "Messages must be 2,000 characters or fewer.",
          );
      }
      const id = randomUUID();
      await messages.insertOne({
        _id: id,
        id,
        sender: userId,
        participants: [userId, input.recipient],
        text,
        mode: input.mode,
        ...(word
          ? {
              word: {
                text: word.text,
                pinyin: word.pinyin,
                meaning: word.meaning,
              },
            }
          : {}),
        createdAt: new Date().toISOString(),
      });
    } else {
      const message = await messages.findOne({
        id: input.messageId,
        participants: userId,
      });
      if (!message?.word) throw new HttpError(404, "Shared word not found.");
      const { banks, words } = await collections();
      if (!(await banks.findOne({ userId, id: input.bankId })))
        throw new HttpError(404, "Word bank not found.");
      const id = randomUUID();
      const filter = {
        userId,
        bankId: input.bankId,
        text: message.word.text,
        meaning: message.word.meaning,
      };
      try {
        await words.updateOne(
          filter,
          {
            $setOnInsert: {
              _id: id,
              id,
              ...filter,
              pinyin: message.word.pinyin,
              context: "",
              lessonId: "",
              start: 0,
              createdAt: new Date().toISOString(),
            },
          },
          { upsert: true },
        );
      } catch (error) {
        if (!(
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === 11000
        ))
          throw error;
      }
      return Response.json(publicDoc((await words.findOne(filter))!));
    }
    return Response.json({ ok: true });
  });

