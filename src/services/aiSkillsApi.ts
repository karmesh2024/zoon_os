// @ts-nocheck
import axios from 'axios';

const API_BASE_URL = '/api/zoon/skills';

// ========================================
// Ø§Ù„Ø£Ù†ÙˆØ§Ø¹ (Types)
// ========================================

export interface AISkillFunction {
  id?: string;
  skill_id?: string;
  name: string;
  label: string;
  description: string;
  type: 'internal' | 'webhook' | 'hitl' | 'pipeline' | 'handler' | 'python';
  endpoint?: string;
  input_schema: Record<string, any>;
  is_active: boolean;
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
}

export interface AISkill {
  id: string;
  name: string;
  description: string;
  type: string;
  input_schema: any;
  webhook_url?: string;
  is_active: boolean;
  category?: string;
  icon?: string;
  source?: string;
  pipeline_id?: string;
  ai_skill_functions?: AISkillFunction[];
  code_content?: string;
  created_at?: string;
  updated_at?: string;
}

export type AISkillCreatePayload = Partial<AISkill> & {
  functions?: Partial<AISkillFunction>[];
};

// ========================================
// Ø¯ÙˆØ§Ù„ Ø§Ù„Ø§ØªØµØ§Ù„ Ø¨Ø§Ù„Ù€ API
// ========================================

export const fetchAISkills = async (): Promise<AISkill[]> => {
  const response = await fetch(API_BASE_URL);
  if(!response.ok) throw new Error('Failed to fetch skills');
  return response.json();
};

export const createAISkill = async (data: AISkillCreatePayload): Promise<AISkill> => {
  const response = await fetch(API_BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if(!response.ok) throw new Error('Failed to create skill');
  return response.json();
};

export const updateAISkill = async (id: string, data: AISkillCreatePayload): Promise<AISkill> => {
  const response = await fetch(`${API_BASE_URL}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if(!response.ok) throw new Error('Failed to update skill');
  return response.json();
};

export const deleteAISkill = async (id: string): Promise<void> => {
  const response = await fetch(`${API_BASE_URL}/${id}`, { method: 'DELETE' });
  if(!response.ok) throw new Error('Failed to delete skill');
};

