import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import "dotenv/config";

const sourceBucket = process.env.LOCAL_S3_BUCKET || "storycanvas-assets";
const sourceClient = new S3Client({
  endpoint: process.env.LOCAL_S3_ENDPOINT || "http://localhost:9000",
  region: "auto",
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.LOCAL_S3_ACCESS_KEY_ID || "storycanvas",
    secretAccessKey: process.env.LOCAL_S3_SECRET_ACCESS_KEY || "change_me_123",
  },
});

const targetEndpoint = (process.env.S3_ENDPOINT || "").trim();
const targetBucket = (process.env.S3_BUCKET || "storycanvas-assets").trim();
const targetAccessKey = (process.env.S3_ACCESS_KEY_ID || "").trim();
const targetSecretKey = (process.env.S3_SECRET_ACCESS_KEY || "").trim();

if (!targetEndpoint || !targetAccessKey || !targetSecretKey) {
  console.error(
    "Missing S3_ENDPOINT, S3_ACCESS_KEY_ID, or S3_SECRET_ACCESS_KEY in apps/api/.env",
  );
  process.exit(1);
}

if (targetEndpoint.includes("localhost") || targetEndpoint.includes("127.0.0.1")) {
  console.error(
    `S3_ENDPOINT points to local (${targetEndpoint}). Please configure [BO 2] cloud S3 in apps/api/.env first.`,
  );
  process.exit(1);
}

const targetClient = new S3Client({
  endpoint: targetEndpoint,
  region: (process.env.S3_REGION || "ap-southeast-1").trim(),
  forcePathStyle: (process.env.S3_FORCE_PATH_STYLE || "true") !== "false",
  credentials: {
    accessKeyId: targetAccessKey,
    secretAccessKey: targetSecretKey,
  },
});

async function ensureTargetBucket() {
  try {
    await targetClient.send(new HeadBucketCommand({ Bucket: targetBucket }));
  } catch {
    console.log(`Creating target bucket "${targetBucket}"...`);
    await targetClient.send(new CreateBucketCommand({ Bucket: targetBucket }));
  }
}

async function listAllSourceKeys() {
  const keys = [];
  let continuationToken;
  do {
    const res = await sourceClient.send(
      new ListObjectsV2Command({
        Bucket: sourceBucket,
        ContinuationToken: continuationToken,
      }),
    );
    for (const item of res.Contents ?? []) {
      if (item.Key) keys.push(item.Key);
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);
  return keys;
}

async function existsOnTarget(key) {
  try {
    await targetClient.send(
      new HeadObjectCommand({ Bucket: targetBucket, Key: key }),
    );
    return true;
  } catch {
    return false;
  }
}

function guessContentType(key) {
  if (key.endsWith(".jpg") || key.endsWith(".jpeg")) return "image/jpeg";
  if (key.endsWith(".webp")) return "image/webp";
  if (key.endsWith(".svg")) return "image/svg+xml";
  return "image/png";
}

async function main() {
  console.log(`Source: MinIO (${sourceBucket})`);
  console.log(`Target: ${targetEndpoint}/${targetBucket}`);

  await ensureTargetBucket();
  const keys = await listAllSourceKeys();
  console.log(`Found ${keys.length} files in local MinIO.`);

  let copied = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const progress = `[${i + 1}/${keys.length}]`;
    try {
      if (await existsOnTarget(key)) {
        skipped++;
        console.log(`${progress} SKIP (exists): ${key}`);
        continue;
      }

      const obj = await sourceClient.send(
        new GetObjectCommand({ Bucket: sourceBucket, Key: key }),
      );
      const bytes = await obj.Body.transformToByteArray();

      await targetClient.send(
        new PutObjectCommand({
          Bucket: targetBucket,
          Key: key,
          Body: Buffer.from(bytes),
          ContentType: obj.ContentType || guessContentType(key),
        }),
      );
      copied++;
      console.log(`${progress} OK: ${key}`);
    } catch (err) {
      failed++;
      console.error(
        `${progress} FAIL: ${key} -> ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  console.log(
    `\nDone! Copied: ${copied}, Skipped: ${skipped}, Failed: ${failed}`,
  );
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
