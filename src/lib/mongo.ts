import { MongoClient, type Collection, type Db, type Document } from "mongodb";

// Cached across hot reloads in dev and across invocations on serverless.
const g = globalThis as unknown as { _mongo?: Promise<MongoClient> };

export function hasMongo(): boolean {
  return Boolean(process.env.MONGODB_URI);
}

export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set.");
  if (!g._mongo) {
    g._mongo = new MongoClient(uri, { maxPoolSize: 5 }).connect();
  }
  const client = await g._mongo;
  return client.db(process.env.MONGODB_DB || "velocity");
}

export type UserDoc = {
  _id: string;
  email: string;
  passwordHash: string;
  geminiWorkflowsUsed?: number;
  createdAt: Date;
};
export type ConversationDoc = {
  _id: string;
  userId: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
};
export type MessageDoc = {
  _id: string;
  conversationId: string;
  userId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
};

export async function col<T extends Document>(name: string): Promise<Collection<T>> {
  return (await getDb()).collection<T>(name);
}

let indexed = false;
export async function ensureIndexes() {
  if (indexed) return;
  const db = await getDb();
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("conversations").createIndex({ userId: 1, updatedAt: -1 }),
    db.collection("messages").createIndex({ conversationId: 1, createdAt: 1 }),
  ]);
  indexed = true;
}
