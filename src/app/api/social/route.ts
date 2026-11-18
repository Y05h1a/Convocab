import { clerkClient } from "@clerk/nextjs/server";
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
import { socialAction, type SocialMessage } from "@/lib/social";
export const runtime = "nodejs";
type Profile = { _id: string; code: string; name: string; contacts: string[] };
type Message = SocialMessage & { _id: string };
async function storage(userId: string) {
  const db = await database();
  const profiles = db.collection<Profile>("socialProfiles");
  const existing = await profiles.findOne({ _id: userId });
  let initialName = "Mandarin learner";
  if (!existing) {
    const user = await (await clerkClient()).users.getUser(userId);
    initialName =
      user.username ||
      [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      initialName;
  }
  await profiles.updateOne(
    { _id: userId },
    {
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
    messages: db.collection<Message>("socialMessages"),
    me: (await profiles.findOne({ _id: userId }))!,
  };
}
export const GET = () =>
  handle(async () => {
    const userId = await owner();
    const { profiles, messages, me } = await storage(userId);
    const contacts = await profiles
      .find({ _id: { $in: me.contacts } })
      .toArray();
    const history = await messages
      .find({ participants: userId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(300)
      .toArray();
    return Response.json(
      {
        me: { id: userId, name: me.name },
        contacts: contacts.map((p) => ({ id: p._id, name: p.name })),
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
    const { profiles, messages, me } = await storage(userId);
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
          $setOnInsert: {
            code: randomUUID(),
            name:
              peer.username ||
              [peer.firstName, peer.lastName].filter(Boolean).join(" ") ||
              "Mandarin learner",
          },
          $addToSet: { contacts: userId },
        },
        { upsert: true },
      );
      await profiles.updateOne(
        { _id: userId },
        { $addToSet: { contacts: peer.id } },
      );
      return Response.json({ contactId: peer.id });
    } else if (input.action === "send") {
      if (!me.contacts.includes(input.recipient))
        throw new HttpError(403, "Connect with this learner first.");
      const { words } = await collections();
      const word = input.wordId
        ? await words.findOne({ userId, id: input.wordId })
        : null;
      if (input.wordId && !word)
        throw new HttpError(404, "That word is no longer in your bank.");
      const id = randomUUID();
      await messages.insertOne({
        _id: id,
        id,
        sender: userId,
        participants: [userId, input.recipient],
        text: input.text,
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
