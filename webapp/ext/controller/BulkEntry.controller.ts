import Controller from "sap/ui/core/mvc/Controller";
import JSONModel from "sap/ui/model/json/JSONModel";
import ODataModel from "sap/ui/model/odata/v4/ODataModel";
import ODataListBinding from "sap/ui/model/odata/v4/ODataListBinding";
import Context from "sap/ui/model/odata/v4/Context";
import Filter from "sap/ui/model/Filter";
import Table from "sap/m/Table";
import MessageBox from "sap/m/MessageBox";
import MessageToast from "sap/m/MessageToast";
import ResourceModel from "sap/ui/model/resource/ResourceModel";
import ResourceBundle from "sap/base/i18n/ResourceBundle";
import Messaging from "sap/ui/core/Messaging";
import Message from "sap/ui/core/message/Message";
import { Button$PressEvent } from "sap/m/Button";
import ColumnListItem from "sap/m/ColumnListItem";
import { Entry, validateEntries } from "../model/BulkValidation";

/** @namespace com.golive.demiroren.zmmhesaptayin.ext.controller */
export default class BulkEntry extends Controller {
    private readonly group = "bulkCreate";
    private readonly service = "com.sap.gateway.srvd.zui_mm_hesaptayin_o4.v0001.";
    private pending: Context[] = [];
    private state = new JSONModel({ busy: false, pending: 0 });
    private unload = (event: BeforeUnloadEvent): void => {
        if (this.pending.length) {
            event.preventDefault();
            event.returnValue = "";
        }
    };

    onInit(): void {
        this.getView()!.setModel(this.state, "bulk");
        // Warn before a browser reload would lose locally queued rows.
        // eslint-disable-next-line @sap-ux/fiori-tools/sap-forbidden-window-property
        window.addEventListener("beforeunload", this.unload);
    }

    onExit(): void {
        window.removeEventListener("beforeunload", this.unload);
        this.state.destroy();
    }

    private text(key: string, args?: string[]): string {
        const bundle = (this.getView()!.getModel("i18n") as ResourceModel).getResourceBundle() as ResourceBundle;
        return bundle.getText(key, args) || key;
    }

    private binding(): ODataListBinding {
        return (this.byId("entryTable") as Table).getBinding("items") as ODataListBinding;
    }

    private model(): ODataModel {
        return this.getView()!.getModel() as ODataModel;
    }

    private updatePending(): void {
        this.state.setProperty("/pending", this.pending.length);
    }

    applyFilters(info?: { filters?: Filter[]; search?: string }): void {
        if (this.pending.length) {
            MessageToast.show(this.text("finishEntryFirst"));
            return;
        }
        const binding = this.binding();
        binding.changeParameters({ $search: info?.search || undefined });
        binding.filter(info?.filters || []);
    }

    onAdd(): void {
        if (this.state.getProperty("/busy")) {
            return;
        }
        const table = this.byId("entryTable") as Table;
        table.attachEventOnce("updateFinished", () => {
            (table.getItems()[0] as ColumnListItem)?.getCells()[0]?.focus();
        });
        const context = this.binding().create({ Bukrs: "", Knttp: "", Saknr: "", IsActiveEntity: false }, true);
        // POSTs stay queued in the API group until the user chooses Save.
        context.created()?.catch(() => { /* Discard rejects the creation promise. */ });
        this.pending.unshift(context);
        this.updatePending();
    }

    async onRemove(event: Button$PressEvent): Promise<void> {
        const context = event.getSource().getBindingContext() as Context;
        if (this.state.getProperty("/busy") || !context.isTransient() || !this.pending.includes(context)) {
            return;
        }
        await context.delete("$direct");
        this.pending.splice(this.pending.indexOf(context), 1);
        this.updatePending();
    }

    private async action(context: Context, name: string): Promise<void> {
        const action = this.model().bindContext(`${this.service}${name}(...)`, context);
        try {
            await action.invoke("$direct");
        } finally {
            action.destroy();
        }
    }

    private async rebuildTransientRows(): Promise<void> {
        // A rejected POST can remain queued for retry. Replace only local,
        // transient contexts so the next POST contains all current input fields,
        // including fields that the user did not change after the error.
        const rows = this.pending.filter((context) => context.isTransient()).map((context) => {
            const data = context.getObject() as Entry;
            return { context, data: { Bukrs: data.Bukrs, Knttp: data.Knttp, Saknr: data.Saknr, IsActiveEntity: false } };
        });
        for (const { context, data } of rows.reverse()) {
            const index = this.pending.indexOf(context);
            await context.delete("$direct");
            const replacement = this.binding().create(data, true);
            replacement.created()?.catch(() => { /* Local cancellation on retry or discard. */ });
            this.pending[index] = replacement;
        }
    }

    async onSave(): Promise<void> {
        if (this.state.getProperty("/busy") || !this.pending.length) {
            return;
        }
        const issues = validateEntries(this.pending.map((context) => context.getObject() as Entry));
        if (issues.length) {
            MessageBox.error(issues.map((issue) => this.text(`entry_${issue.reason}`, [String(issue.row)])).join("\n"));
            return;
        }
        this.state.setProperty("/busy", true);
        let saved = 0;
        try {
            await this.rebuildTransientRows();
            await this.model().submitBatch(this.group);
            // submitBatch also resolves for failed individual POSTs. Never await
            // created() here: it stays pending until a failed POST is retried.
            if (this.pending.some((context) => context.isTransient())) {
                throw new Error(this.text("createFailed"));
            }
            for (const context of [...this.pending]) {
                await this.action(context, "Prepare");
                await this.action(context, "Activate");
                this.pending.splice(this.pending.indexOf(context), 1);
                saved++;
                this.updatePending();
            }
            this.binding().refresh();
            MessageToast.show(this.text("savedRows", [String(saved)]));
        } catch (error) {
            const messages = (Messaging.getMessageModel().getData() as Message[])
                .filter((message) => message.getMessageProcessor() === this.model())
                .map((message) => message.getMessage());
            MessageBox.error(this.text("saveFailed", [String(saved), String(this.pending.length)]), {
                details: [error instanceof Error ? error.message : String(error), ...messages].join("\n")
            });
        } finally {
            this.state.setProperty("/busy", false);
        }
    }

    onDiscard(): void {
        if (this.state.getProperty("/busy") || !this.pending.length) {
            return;
        }
        MessageBox.confirm(this.text("confirmDiscard"), {
            onClose: (choice) => {
                if (choice === String(MessageBox.Action.OK)) {
                    void this.discard();
                }
            }
        });
    }

    private async discard(): Promise<void> {
        this.state.setProperty("/busy", true);
        try {
            for (const context of [...this.pending]) {
                await context.delete("$direct");
                this.pending.splice(this.pending.indexOf(context), 1);
                this.updatePending();
            }
            this.binding().refresh();
        } catch (error) {
            MessageBox.error(error instanceof Error ? error.message : String(error));
        } finally {
            this.state.setProperty("/busy", false);
        }
    }
}
