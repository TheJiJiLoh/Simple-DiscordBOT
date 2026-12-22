"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  RiAddLine,
  RiDeleteBinLine,
  RiPencilLine,
  RiRefreshLine,
  RiTerminalBoxLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Textarea } from "@/components/base/textarea/textarea";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { SearchField } from "@/components/base/search-field/search-field";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { toast } from "@/components/base/toast/toast";
import { useI18n } from "@/i18n";
import { apiFetch } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { errorLabel } from "@/lib/labels";
import type { CustomCommand } from "@/lib/types";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  InlineError,
  LoadingBlock,
  PageHeader,
} from "../ui";

const NAME_PATTERN = /^[a-z0-9_-]{1,32}$/;

type EditorState =
  | { mode: "create" }
  | { mode: "edit"; command: CustomCommand }
  | null;

export function CustomCommandsView() {
  const { t, formatNumber, formatRelative } = useI18n();
  const { data, error, loading, refreshing, refresh } = useApi<{ commands: CustomCommand[] }>("/custom-commands", {
    refreshInterval: 30_000,
  });
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<EditorState>(null);
  const [name, setName] = useState("");
  const [response, setResponse] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomCommand | null>(null);
  const [deleting, setDeleting] = useState(false);

  const commands = useMemo(() => {
    const list = data?.commands ?? [];
    const needle = query.trim().toLowerCase();
    const filtered = needle
      ? list.filter(
          (command) => command.name.toLowerCase().includes(needle) || command.response.toLowerCase().includes(needle),
        )
      : list;
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  }, [data, query]);

  const openCreate = () => {
    setName("");
    setResponse("");
    setFormError(null);
    setEditor({ mode: "create" });
  };

  const openEdit = (command: CustomCommand) => {
    setName(command.name);
    setResponse(command.response);
    setFormError(null);
    setEditor({ mode: "edit", command });
  };

  const closeEditor = () => {
    if (pending) return;
    setEditor(null);
    setFormError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor || pending) return;
    const trimmedResponse = response.trim();
    const trimmedName = name.trim().toLowerCase();

    if (editor.mode === "create" && !NAME_PATTERN.test(trimmedName)) {
      setFormError(t("custom.errorInvalidName"));
      return;
    }
    if (!trimmedResponse) {
      setFormError(t("custom.errorEmpty"));
      return;
    }
    if (trimmedResponse.length > 1900) {
      setFormError(t("custom.errorTooLong"));
      return;
    }

    setPending(true);
    setFormError(null);
    try {
      if (editor.mode === "create") {
        await apiFetch("/custom-commands", {
          method: "POST",
          body: { name: trimmedName, response: trimmedResponse },
        });
        toast.success(t("custom.created", { name: trimmedName }));
      } else {
        await apiFetch(`/custom-commands/${encodeURIComponent(editor.command.name)}`, {
          method: "PUT",
          body: { response: trimmedResponse },
        });
        toast.success(t("custom.updated", { name: editor.command.name }));
      }
      setEditor(null);
      refresh();
    } catch (err) {
      setFormError(errorLabel(err, t, "custom.errorGeneric"));
    } finally {
      setPending(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    const targetName = deleteTarget.name;
    try {
      await apiFetch(`/custom-commands/${encodeURIComponent(targetName)}`, { method: "DELETE" });
      toast.success(t("custom.deleted", { name: targetName }));
      setDeleteTarget(null);
      refresh();
    } catch (err) {
      toast.error(errorLabel(err, t, "custom.errorGeneric"));
    } finally {
      setDeleting(false);
    }
  };

  const refreshButton = (
    <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={refresh} disabled={refreshing}>
      {t("common.refresh")}
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t("custom.title")}
        subtitle={t("custom.subtitle")}
        actions={
          <>
            {refreshButton}
            <Button size="small" leadingIcon={RiAddLine} onClick={openCreate}>
              {t("custom.add")}
            </Button>
          </>
        }
      />

      {loading && !data ? (
        <Card className="p-5">
          <LoadingBlock rows={4} />
        </Card>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : data ? (
        <Card className="flex min-w-0 flex-col gap-5 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-body-2-regular text-text-secondary">
              {t("overview.stat.customCommands")}:{" "}
              <span className="text-text-primary tabular-nums">{formatNumber(data.commands.length)}</span>
            </p>
            <SearchField
              aria-label={t("custom.searchPlaceholder")}
              placeholder={t("custom.searchPlaceholder")}
              value={query}
              onChange={setQuery}
              size="small"
              className="w-full sm:w-64"
            />
          </div>

          {data.commands.length === 0 ? (
            <EmptyState
              icon={RiTerminalBoxLine}
              title={t("custom.empty")}
              className="py-12"
            />
          ) : commands.length === 0 ? (
            <EmptyState icon={RiTerminalBoxLine} title={t("common.noResults")} className="py-12" />
          ) : (
            <div className="-mx-2 min-w-0">
              <Table aria-label={t("custom.title")} size="sm">
                <TableHeader>
                  <TableColumn isRowHeader>{t("custom.col.name")}</TableColumn>
                  <TableColumn>{t("custom.col.response")}</TableColumn>
                  <TableColumn>{t("custom.col.usage")}</TableColumn>
                  <TableColumn>{t("custom.col.actions")}</TableColumn>
                </TableHeader>
                <TableBody>
                  {commands.map((command) => (
                    <TableRow key={command.name} id={command.name}>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-body-2-medium text-text-primary" dir="ltr">
                          <span className="text-text-tertiary">!</span>
                          {command.name}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className="block max-w-[520px] truncate text-body-2-regular text-text-secondary"
                          title={command.response}
                        >
                          {command.response}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-body-2-medium text-text-primary tabular-nums">
                            {t("custom.uses", { count: formatNumber(command.usage?.count ?? 0) })}
                          </span>
                          <span className="text-caption-1-regular text-text-tertiary">
                            {command.usage?.lastUsedAt ? formatRelative(command.usage.lastUsedAt) : t("common.never")}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="small"
                            iconOnly
                            leadingIcon={RiPencilLine}
                            aria-label={`${t("custom.edit")} !${command.name}`}
                            onClick={() => openEdit(command)}
                          />
                          <Button
                            variant="ghost"
                            size="small"
                            iconOnly
                            leadingIcon={RiDeleteBinLine}
                            aria-label={`${t("custom.delete")} !${command.name}`}
                            className="text-text-error-primary hover:bg-background-tertiary-error"
                            onClick={() => setDeleteTarget(command)}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      ) : null}

      <Modal
        isOpen={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) closeEditor();
        }}
        size="lg"
      >
        <ModalHeader
          title={editor?.mode === "edit" ? t("custom.editTitle") : t("custom.addTitle")}
          description={editor?.mode === "edit" ? `!${editor.command.name}` : undefined}
        />
        <ModalBody>
          <form id="custom-command-form" onSubmit={submit} className="flex flex-col gap-4 pt-1">
            <Input
              label={t("custom.nameLabel")}
              placeholder={t("custom.namePlaceholder")}
              value={name}
              onChange={(value) => {
                setName(value.toLowerCase());
                if (formError) setFormError(null);
              }}
              hint={t("custom.nameHint")}
              isDisabled={editor?.mode === "edit" || pending}
              autoFocus={editor?.mode === "create"}
              isInvalid={Boolean(formError) && editor?.mode === "create"}
            />
            <Textarea
              label={t("custom.responseLabel")}
              placeholder={t("custom.responsePlaceholder")}
              value={response}
              onChange={(value) => {
                setResponse(value);
                if (formError) setFormError(null);
              }}
              rows={6}
              maxLength={1900}
              showCount
              hint={t("custom.responseHint")}
              isDisabled={pending}
              isInvalid={Boolean(formError)}
              autoFocus={editor?.mode === "edit"}
            />
            {formError ? <InlineError message={formError} /> : null}
          </form>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={closeEditor} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="custom-command-form" disabled={pending || !name.trim() || !response.trim()}>
            {pending
              ? t("common.saving")
              : editor?.mode === "edit"
                ? t("custom.save")
                : t("custom.create")}
          </Button>
        </ModalFooter>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title={t("custom.deleteTitle")}
        description={deleteTarget ? t("custom.deleteBody", { name: deleteTarget.name }) : undefined}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={confirmDelete}
        isPending={deleting}
      />
    </>
  );
}
