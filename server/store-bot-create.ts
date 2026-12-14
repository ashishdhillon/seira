import type { ApprovalMode } from "../shared/approval-mode.ts";
import type { BotRecord } from "./store.ts";

export type BotCreateProfile = Partial<Pick<BotRecord,
  "name" | "title" | "description" | "soul" | "color" | "mascotExpression" | "mascotPersonality" | "mascotBody" |
  "mascotFaceColor" | "mascotAccessories" | "modelSelection" | "section" | "cwd" | "visibility" |
  "toolScope" | "createdBy" | "reportsTo"
>> & { approvalMode?: Exclude<ApprovalMode, "custom"> };

export interface BotCreateOptions {
  seedMessages?: boolean;
  id?: string;
  threadId?: string;
  beforeShown?: (bot: BotRecord) => void;
  createRetry?: BotRecord["createRetry"];
}
