import { useRef, useState } from "react";
import { X } from "lucide-react";

import { threadsOnOwnModel } from "../../shared/thread-model";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useStore, type Bot } from "@/state/store";

export function ThreadModelsLine({ bot, className }: { bot: Bot; className?: string }) {
  const { dispatch } = useStore();
  const [busy, setBusy] = useState(0);
  const latestRequest = useRef(0);
  const count = threadsOnOwnModel(bot.modelSelection, bot.tasks ?? []).length;
  if (count === 0) return null;
  return (
    <div data-thread-models className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-secondary", className)}>
      <span>{count === 1 ? t("model.threadsOwnModelOne") : t("model.threadsOwnModel", { count })}</span>
      <button
        type="button"
        data-switch-them-too
        onClick={() => {
          const request = ++latestRequest.current;
          dispatch({
            type: "followBotModel",
            botId: bot.id,
            onSettled: (result) => {
              if (request === latestRequest.current) setBusy(result.busy);
            },
          });
        }}
        className="h-6 shrink-0 rounded-full px-2.5 text-[12px] font-medium leading-4 text-ink ring-[0.5px] ring-ink/25 hover:bg-ink/[0.06]"
      >
        {count === 1 ? t("model.switchItToo") : t("model.switchThemToo")}
      </button>
      {busy > 0 && (
        <span data-busy-threads role="status" className="basis-full">
          {busy === 1 ? t("model.busyThreadKeptModelOne") : t("model.busyThreadsKeptModel", { count: busy })}
        </span>
      )}
    </div>
  );
}

export function ThreadModelsNotice({ bot, above, onClose }: { bot: Bot; above: boolean; onClose: () => void }) {
  if (!threadsOnOwnModel(bot.modelSelection, bot.tasks ?? []).length) return null;
  return (
    <div data-thread-models-notice role="status"
      className={cn("menu-surface absolute z-30 flex w-max max-w-[min(300px,calc(100vw-2rem))] items-center gap-2 py-1.5 pl-3 pr-1.5 text-[13px] leading-[18px]", above ? "bottom-full left-0 mb-1" : "right-0 top-full mt-1")}>
      <ThreadModelsLine bot={bot} />
      <button type="button" aria-label={t("common.close")} onClick={onClose}
        className="flex size-6 shrink-0 items-center justify-center rounded-full text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink">
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
