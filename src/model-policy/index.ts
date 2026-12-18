/**
 * 磁帧鱼平台统一工具条模型准入契约（Tool modelPolicy & Model Capability Profile）：
 * - 供平台通用工具条「模型与接入配置」以及所有插件（WebDesign / SEM / SEO / GEO / 视频生成）共同使用。
 */

export type ModelAgentTier = 'flagship' | 'standard' | 'light';
export type ModelPolicyPresetId =
  | 'agentic-coding'
  | 'structured-ops'
  | 'vision-automation'
  | 'general';

export interface ToolModelPolicy {
  preset?: ModelPolicyPresetId;
  strict?: boolean;
  requiredCapabilities?: string[];
  recommendedCapabilities?: string[];
  minContextTokens?: number;
  minOutputTokens?: number;
  allowedTiers?: ModelAgentTier[];
  hint?: string;
}

export interface ModelCapabilityProfile {
  providerId: string;
  modelId: string;
  fullId: string;
  agentTier: ModelAgentTier;
  contextTokens: number;
  maxOutputTokens: number;
  capabilities: string[];
  displayName?: string;
  viaGateway?: boolean;
  gatewayId?: string | null;
}

export interface ModelPolicyVerdict {
  eligible: boolean;
  tier: 'recommended' | 'compatible' | 'incompatible';
  reasons: string[];
}

export const MODEL_POLICY_PRESETS: Record<ModelPolicyPresetId, Required<ToolModelPolicy>> = {
  'agentic-coding': {
    preset: 'agentic-coding',
    strict: true,
    requiredCapabilities: ['tools', 'streaming'],
    recommendedCapabilities: ['vision', 'reasoning'],
    minContextTokens: 128000,
    minOutputTokens: 16384,
    allowedTiers: ['flagship', 'standard'],
    hint: '重度工程构建任务需连续多步读写源码与结构化数据，仅开放原生工具调用稳定且单次输出 ≥16K 的工程级模型。',
  },
  'structured-ops': {
    preset: 'structured-ops',
    strict: true,
    requiredCapabilities: ['tools', 'streaming'],
    recommendedCapabilities: ['reasoning'],
    minContextTokens: 64000,
    minOutputTokens: 8192,
    allowedTiers: ['flagship', 'standard'],
    hint: '多工具编排任务需稳定原生 Tool Calling 与 ≥8K 输出能力。',
  },
  'vision-automation': {
    preset: 'vision-automation',
    strict: true,
    requiredCapabilities: ['tools', 'vision', 'streaming'],
    recommendedCapabilities: ['reasoning'],
    minContextTokens: 64000,
    minOutputTokens: 8192,
    allowedTiers: ['flagship', 'standard'],
    hint: '视觉自动化任务强制要求模型具备图像理解（vision）与原生工具调用能力。',
  },
  general: {
    preset: 'general',
    strict: false,
    requiredCapabilities: ['text'],
    recommendedCapabilities: [],
    minContextTokens: 16000,
    minOutputTokens: 2048,
    allowedTiers: ['flagship', 'standard', 'light'],
    hint: '通用轻量任务不限制模型级别。',
  },
};

export function normalizeToolModelPolicy(raw?: ToolModelPolicy | null): Required<ToolModelPolicy> {
  if (!raw || typeof raw !== 'object') return { ...MODEL_POLICY_PRESETS.general };
  const presetKey: ModelPolicyPresetId =
    raw.preset && raw.preset in MODEL_POLICY_PRESETS ? raw.preset : 'general';
  const base = MODEL_POLICY_PRESETS[presetKey];
  return {
    ...base,
    ...raw,
    preset: presetKey,
    requiredCapabilities: Array.isArray(raw.requiredCapabilities)
      ? raw.requiredCapabilities
      : base.requiredCapabilities,
    recommendedCapabilities: Array.isArray(raw.recommendedCapabilities)
      ? raw.recommendedCapabilities
      : base.recommendedCapabilities,
    allowedTiers: Array.isArray(raw.allowedTiers) ? raw.allowedTiers : base.allowedTiers,
  };
}

export function evaluateModelForPolicy(
  profile: ModelCapabilityProfile,
  rawPolicy?: ToolModelPolicy | null,
): ModelPolicyVerdict {
  const policy = normalizeToolModelPolicy(rawPolicy);
  const reasons: string[] = [];
  const caps = new Set(profile.capabilities || []);

  for (const reqCap of policy.requiredCapabilities) {
    if (!caps.has(reqCap)) reasons.push(`缺少必需能力：${reqCap}`);
  }
  if (policy.minContextTokens && profile.contextTokens < policy.minContextTokens) {
    reasons.push(
      `上下文窗口仅 ${Math.round(profile.contextTokens / 1000)}K（需 ≥${Math.round(policy.minContextTokens / 1000)}K）`,
    );
  }
  if (policy.minOutputTokens && profile.maxOutputTokens < policy.minOutputTokens) {
    reasons.push(
      `单次最大输出仅 ${Math.round(profile.maxOutputTokens / 1024)}K（需 ≥${Math.round(policy.minOutputTokens / 1024)}K）`,
    );
  }
  if (!policy.allowedTiers.includes(profile.agentTier)) {
    reasons.push(`模型工程评级为 ${profile.agentTier}，不满足当前工具要求`);
  }

  if (reasons.length > 0) {
    return { eligible: false, tier: 'incompatible', reasons };
  }

  const hitsRec = policy.recommendedCapabilities.every((c) => caps.has(c));
  return {
    eligible: true,
    tier: profile.agentTier === 'flagship' || hitsRec ? 'recommended' : 'compatible',
    reasons: [],
  };
}

export function filterModelsByPolicy<T extends ModelCapabilityProfile>(
  profiles: T[],
  rawPolicy?: ToolModelPolicy | null,
): {
  effectivePolicy: Required<ToolModelPolicy>;
  recommended: Array<T & ModelPolicyVerdict>;
  compatible: Array<T & ModelPolicyVerdict>;
  incompatible: Array<T & ModelPolicyVerdict>;
} {
  const effectivePolicy = normalizeToolModelPolicy(rawPolicy);
  const recommended: Array<T & ModelPolicyVerdict> = [];
  const compatible: Array<T & ModelPolicyVerdict> = [];
  const incompatible: Array<T & ModelPolicyVerdict> = [];

  for (const p of profiles) {
    const verdict = evaluateModelForPolicy(p, effectivePolicy);
    const merged = { ...p, ...verdict };
    if (verdict.tier === 'recommended') recommended.push(merged);
    else if (verdict.tier === 'compatible') compatible.push(merged);
    else incompatible.push(merged);
  }
  return { effectivePolicy, recommended, compatible, incompatible };
}

const FLAGSHIP_RE =
  /claude-(?:sonnet|opus)-[34]|gpt-4\.1(?!-mini|-nano)|gpt-5(?!-mini|-nano)|o3(?!-mini)|o4-mini|gemini-(?:[23]\.\d+-pro|4-(?:hydrogen|pro))|deepseek-(?:v3|v4|chat|reasoner)|qwen3-coder-plus|qwen3-max|glm-5(?:\.[34])?(?!-flash)|kimi-k[23](?!-mini)|minimax-m2/i;
const STANDARD_RE =
  /claude-haiku|gpt-4o|gpt-4\.1-mini|gpt-5-mini|gemini-(?:[23]\.\d+-flash|4-(?:neon|flash))|deepseek-v4\.1-flash|deepseek-flash|glm-5(?:\.\d+)?-flash|qwen3-coder|qwen-plus|mistral-large|command-a|nemotron-3-ultra|gpt-oss-120b|llama-4-scout|qwen3(?:\.|-)8/i;
/** 轻量模型：禁止裸匹配 mini（会误伤 gemini）/ 裸匹配 7b（会误伤 27b、70b） */
const LIGHT_ONLY_RE =
  /:free$|llama-3\.[123]-(?:1|3|8)b|gemma-[234]-|phi-[34]|(?:^|[-_/])(?:mini|nano|lite)(?:[-_/]|$)|(?:^|[-_/])(?:8|7|3|1)b(?:[-_/]|$)|toolcall-fast|gpt-oss-20b/i;
/** Workers AI 中具备稳定工具调用与工程窗口的模型（非一律 light） */
const WORKERS_AI_STANDARD_RE =
  /gpt-oss-120b|llama-4-scout|qwen3(?:\.|-)8|qwen3\.8/i;
const VISION_RE =
  /claude-[34]|gpt-4o|gpt-4\.1|gpt-5|gemini-[234]|gemma-[34]|pixtral|vision|\bvl\b|-vl-|\/vl[.-]|omni|glm-5\.3-flash|glm-4v|qwen.*vl|nemotron.*vl|llava|llama-4-scout/i;
const REASONING_RE =
  /reasoner|thinking|\bo1\b|\bo3\b|\bo4\b|deepseek-v4|claude-(?:sonnet|opus)-4|gemini-(?:[23]\.\d+-pro|4-hydrogen)|r1\b/i;

/**
 * 按提供商与模型 ID 推断标准化能力画像（供 Deploy 顶栏在原生模型目录未携带元数据时兜底评估）。
 */
export function inferModelProfile(providerId: string, modelId: string): ModelCapabilityProfile {
  const pid = String(providerId || 'custom').trim();
  const mid = String(modelId || '').trim();
  const isWorkersAi = pid === 'cloudflare-workers-ai' || mid.includes('@cf/');
  const isFreePool = pid === 'openrouter-free' || mid.endsWith(':free');

  let agentTier: ModelAgentTier = 'standard';
  if (isFreePool) {
    agentTier = 'light';
  } else if (isWorkersAi) {
    // Workers AI 不再整族降为 light：仅小模型 / 无工具族为 light
    agentTier =
      WORKERS_AI_STANDARD_RE.test(mid) && !LIGHT_ONLY_RE.test(mid) ? 'standard' : 'light';
  } else if (FLAGSHIP_RE.test(mid)) {
    agentTier = 'flagship';
  } else if (STANDARD_RE.test(mid)) {
    // 显式 standard 名单优先（如 gpt-4.1-mini），避免被 light 子串规则误降
    agentTier = 'standard';
  } else if (LIGHT_ONLY_RE.test(mid)) {
    agentTier = 'light';
  }

  let contextTokens = 128000;
  if (agentTier === 'light') contextTokens = 32768;
  else if (/gemini-[234]/i.test(mid)) contextTokens = 1000000;
  else if (/claude-[34]/i.test(mid)) contextTokens = 200000;
  else if (isWorkersAi && WORKERS_AI_STANDARD_RE.test(mid)) contextTokens = 128000;

  let maxOutputTokens = 16384;
  if (agentTier === 'light') maxOutputTokens = 4096;
  else if (/deepseek-(?:v4|reasoner|chat|flash)|claude-[34]|gemini-[234]|gpt-4\.1|gpt-5|glm-5/i.test(mid)) {
    maxOutputTokens = 65536;
  } else if (agentTier === 'flagship') maxOutputTokens = 32768;
  else if (isWorkersAi && WORKERS_AI_STANDARD_RE.test(mid)) maxOutputTokens = 16384;

  const caps = new Set<string>(['text', 'streaming']);
  if (agentTier === 'flagship' || agentTier === 'standard') caps.add('tools');
  if (VISION_RE.test(mid) || pid === 'google-ai-studio') caps.add('vision');
  if (REASONING_RE.test(mid)) caps.add('reasoning');

  return {
    providerId: pid,
    modelId: mid,
    fullId: `${pid}/${mid}`,
    agentTier,
    contextTokens,
    maxOutputTokens,
    capabilities: [...caps],
  };
}
