import { pgTable, text, timestamp, integer, uuid, json, boolean } from "drizzle-orm/pg-core";

export const quizzes = pgTable("quizzes", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  batchId: uuid("batch_id").notNull(),
  sessionId: uuid("session_id"),
  tutorId: uuid("tutor_id").notNull(),
  organizationId: uuid("organization_id").notNull(),
  questions: json("questions").notNull(),
  isActive: boolean("is_active").default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const quizResponses = pgTable("quiz_responses", {
  id: uuid("id").primaryKey().defaultRandom(),
  quizId: uuid("quiz_id").notNull(),
  studentId: uuid("student_id").notNull(),
  answers: json("answers").notNull(),
  score: integer("score"),
  submittedAt: timestamp("submitted_at").defaultNow().notNull(),
});
