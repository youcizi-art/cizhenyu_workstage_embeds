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
