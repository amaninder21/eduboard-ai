import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { Router } from "express";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { v4 as uuid } from "uuid";
import { requireAuth } from "./middleware/auth.middleware";
import { validate } from "./middleware/validate.middleware";
import { errorHandler } from "./middleware/error.middleware";

const app = express();
const PORT = process.env.PORT || 4007;

app.use(helmet());
app.use(cors({ origin: "*", credentials: true }));
app.use(morgan("combined"));
app.use(express.json());

const s3 = new S3Client({
  region: process.env.AWS_REGION || "ap-south-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = process.env.AWS_S3_BUCKET!;
const router = Router();

const uploadSchema = z.object({
  fileName: z.string().min(1).max(255),
  fileType: z.string().min(1),
  folder: z.enum(["recordings", "avatars", "attachments"]).default("attachments"),
});

// ── POST /storage/upload-url — get presigned PUT URL ─────────
router.post("/upload-url", requireAuth, validate(uploadSchema), async (req: any, res, next) => {
  try {
    const { fileName, fileType, folder } = req.body;
    const ext = fileName.split(".").pop();
    const key = `${folder}/${req.user.orgId}/${uuid()}.${ext}`;

    const command = new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ContentType: fileType,
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 min
    const publicUrl = `https://${BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;

    res.json({ uploadUrl, publicUrl, key });
  } catch (e) { next(e); }
});

// ── GET /storage/download-url/:key — presigned GET ────────────
router.get("/download-url/:key(*)", requireAuth, async (req: any, res, next) => {
  try {
    const command = new GetObjectCommand({ Bucket: BUCKET, Key: req.params.key });
    const downloadUrl = await getSignedUrl(s3, command, { expiresIn: 3600 }); // 1 hour
    res.json({ downloadUrl });
  } catch (e) { next(e); }
});

// ── DELETE /storage/:key — delete object ──────────────────────
router.delete("/:key(*)", requireAuth, async (req: any, res, next) => {
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: req.params.key }));
    res.json({ deleted: true });
  } catch (e) { next(e); }
});

app.get("/health", (_req, res) => res.json({ service: "storage", status: "ok" }));
app.use("/", router);
app.use(errorHandler);

app.listen(PORT, () => console.log(`[storage-service] running on :${PORT}`));
