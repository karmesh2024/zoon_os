import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase BD-UI
 * Business Domain Canonical Store Server API Route
 */

const storePath = path.join(process.cwd(), 'data', 'business-canonical-store.json');

function ensureDataDirExists() {
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function getStoreData() {
  ensureDataDirExists();
  if (fs.existsSync(storePath)) {
    const raw = fs.readFileSync(storePath, 'utf-8');
    return JSON.parse(raw);
  }
  return null;
}

function saveStoreData(payload: any) {
  ensureDataDirExists();
  fs.writeFileSync(storePath, JSON.stringify(payload, null, 2), 'utf-8');
}

export async function GET() {
  try {
    const data = getStoreData();
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    saveStoreData(payload);
    return NextResponse.json({ success: true, message: 'Store updated successfully' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
