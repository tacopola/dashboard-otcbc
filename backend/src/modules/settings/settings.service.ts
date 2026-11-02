import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as settingsRepository from "./settings.repository";
import type { UpdateSettingsInput } from "./settings.schema";

export async function get() {
  const { mfaPolicy } = await settingsRepository.get();
  return { mfaPolicy };
}

export async function update(actor: Actor, input: UpdateSettingsInput) {
  const before = await settingsRepository.get();
  const after = await settingsRepository.update(input);
  if (input.mfaPolicy && input.mfaPolicy !== before.mfaPolicy) {
    await auditService.record(actor, {
      action: "settings.update",
      entityType: "settings",
      summary: `Two-factor sign-in for users: ${before.mfaPolicy} → ${after.mfaPolicy}`,
    });
  }
  return { mfaPolicy: after.mfaPolicy };
}
