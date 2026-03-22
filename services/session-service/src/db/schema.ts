import { pgTable, text, timestamp, integer, uuid, pgEnum, json, boolean } from "drizzle-orm/pg-core";

export const sessionStatusEnum = pgEnum("session_status", ["scheduled", "live", "ended", "cancelled"]);

export const subjects = pgTable("subjects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  organizationId: uuid("organization_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const batches = pgTable("batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  subjectId: uuid("subject_id").notNull(),
  tutorId: uuid("tutor_id").notNull(),
  organizationId: uuid("organization_id").notNull(),
  maxStudents: integer("max_students").default(30),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const enrollments = pgTable("enrollments", {
  id: uuid("id").primaryKey().defaultRandom(),
  batchId: uuid("batch_id").notNull(),
  studentId: uuid("student_id").notNull(),
  enrolledAt: timestamp("enrolled_at").defaultNow().notNull(),
});

export const liveSessions = pgTable("live_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  batchId: uuid("batch_id").notNull(),
  tutorId: uuid("tutor_id").notNull(),
  organizationId: uuid("organization_id").notNull(),
  status: sessionStatusEnum("status").default("scheduled").notNull(),
  scheduledAt: timestamp("scheduled_at"),
  startedAt: timestamp("started_at"),
  endedAt: timestamp("ended_at"),
  durationSeconds: integer("duration_seconds"),
  whiteboardSnapshot: json("whiteboard_snapshot"),
  recordingUrl: text("recording_url"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sessionAttendees = pgTable("session_attendees", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id").notNull(),
  userId: uuid("user_id").notNull(),
  joinedAt: timestamp("joined_at").defaultNow().notNull(),
  leftAt: timestamp("left_at"),
});
