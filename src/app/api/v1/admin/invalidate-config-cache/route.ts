import { NextResponse } from 'next/server';
import { invalidateSwarmConfigCache } from '@/services/swarm-config.service';

export async function POST() {
  try {
    invalidateSwarmConfigCache();
    return NextResponse.json({ success: true, message: 'Master config cache invalidated successfully' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
