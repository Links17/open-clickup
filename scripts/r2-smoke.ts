import "dotenv/config";
import { AwsClient } from "aws4fetch";
import { putFile, getFile, deleteFileByUrl, objectUrl } from "../lib/storage";

const accountId = process.env.R2_ACCOUNT_ID!;
const bucket = process.env.R2_BUCKET!;
const client = new AwsClient({
  accessKeyId: process.env.R2_ACCESS_KEY_ID!,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  service: "s3",
  region: "auto",
});
const origin = `https://${accountId}.r2.cloudflarestorage.com`;

async function main() {
  const key = `smoke/${Date.now()}.txt`;
  const url = await putFile(key, Buffer.from("hello-r2"), "text/plain");
  console.log("PUT", url);

  const got = await getFile(key);
  const text = await got.text();
  if (text !== "hello-r2") throw new Error(`GET mismatch: ${text}`);
  console.log("GET ok", got.status);

  await deleteFileByUrl(objectUrl(key));
  const after = await client.fetch(`${origin}/${bucket}/${key}`, { method: "GET" });
  if (after.status !== 404) throw new Error(`DELETE unexpected ${after.status}`);
  console.log("DELETE ok");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
