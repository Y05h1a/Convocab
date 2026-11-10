import {
  BlobError,
  BlobServiceRateLimited,
  BlobFileTooLargeError,
  BlobClientTokenExpiredError,
} from "@vercel/blob";
import { serviceMessages } from "./service-messages";

export function blobErrorMessage(
  error: unknown,
  guest = false,
): string | undefined {
  if (error instanceof BlobFileTooLargeError)
    return guest
      ? "File too large. Guests can upload audio up to 10 MB."
      : "File too large. Choose audio up to 50 MB.";
  if (error instanceof BlobServiceRateLimited)
    return serviceMessages.uploadBusy;
  if (error instanceof BlobClientTokenExpiredError)
    return "Your upload session expired. Please select the file again.";
  // A suspended store is not necessarily a quota: don't claim a cause we cannot verify.
  if (error instanceof BlobError) return serviceMessages.uploadUnavailable;
}
