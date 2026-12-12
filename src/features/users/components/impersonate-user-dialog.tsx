"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import type { z } from "zod";
import { useRouter } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormError, FormField, FormLabel } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useServiceModeAction } from "@/shared/components/service-mode/use-service-mode-action";
import { isUsersErrorCode } from "../contracts/error-codes";
import {
  startImpersonationSchema,
  type StartImpersonationValues,
} from "../contracts/user-impersonation.schemas";
import type { UserAccountListItem } from "../contracts/user-account.types";
import { startImpersonationCommand } from "../services/commands/start-impersonation-command";

const USERS_PREFIX = "users.";

type ImpersonateFormValues = z.input<typeof startImpersonationSchema>;

export function ImpersonateUserDialog({
  user,
  open,
  onOpenChange,
}: {
  user: Pick<UserAccountListItem, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("users");
  const tc = useTranslations("common");
  const router = useRouter();
  const serviceModeAction = useServiceModeAction();
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ImpersonateFormValues, unknown, StartImpersonationValues>({
    resolver: zodResolver(startImpersonationSchema),
    defaultValues: { userId: user.id, reason: "" },
  });
  const reason = useWatch({ control, name: "reason" });
  const reasonError = errors.reason?.message;

  function close() {
    reset();
    onOpenChange(false);
  }

  async function onSubmit(values: StartImpersonationValues) {
    const result = await serviceModeAction.run(
      startImpersonationCommand,
      values,
    );
    if (result === null) {
      return;
    }
    if (result.success) {
      close();
      router.push("/");
      router.refresh();
    } else {
      toast.error(result.error ?? t("errors.impersonation-start-failed"));
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      >
        <DialogContent>
          <form onSubmit={handleSubmit(onSubmit)}>
            <DialogHeader>
              <DialogTitle>
                {t("impersonate-dialog-title", { name: user.name })}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <FormField>
                <FormLabel htmlFor="impersonate-reason" required>
                  {t("impersonate-reason-label")}
                </FormLabel>
                <Textarea
                  id="impersonate-reason"
                  aria-invalid={!!reasonError}
                  {...register("reason")}
                />
                {reasonError && isUsersErrorCode(reasonError) && (
                  <FormError>
                    {t(`errors.${reasonError.slice(USERS_PREFIX.length)}`)}
                  </FormError>
                )}
              </FormField>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={close}
                disabled={isSubmitting}
              >
                {tc("cancel")}
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || reason.trim().length === 0}
              >
                {t("impersonate-submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {serviceModeAction.dialog}
    </>
  );
}
