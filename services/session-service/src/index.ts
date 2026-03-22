import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { sessionRouter } from "./routes/session.routes";
import { batchRouter } from "./routes/batch.routes";
import { errorHandler } from "./middleware/error.middleware";

const app = express();
const PORT = process.env.PORT || 4003;

app.use(helmet());
app.use(cors({ origin: "*", credentials: true }));
app.use(morgan("combined"));
app.use(express.json());

app.get("/health", (_req, res) => res.json({ service: "session", status: "ok" }));
app.use("/sessions", sessionRouter);
app.use("/batches", batchRouter);
app.use(errorHandler);

app.listen(PORT, () => console.log(`[session-service] running on :${PORT}`));
