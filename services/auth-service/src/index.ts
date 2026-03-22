import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { authRouter } from "./routes/auth.routes";
import { errorHandler } from "./middleware/error.middleware";

const app = express();
const PORT = process.env.PORT || 4001;

app.use(helmet());
app.use(cors({ origin: process.env.ALLOWED_ORIGINS?.split(",") || "*", credentials: true }));
app.use(morgan("combined"));
app.use(express.json());

app.get("/health", (_req, res) => res.json({ service: "auth", status: "ok", ts: Date.now() }));
app.use("/", authRouter);
app.use(errorHandler);

app.listen(PORT, () => console.log(`[auth-service] running on :${PORT}`));
