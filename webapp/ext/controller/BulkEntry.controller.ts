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
import FileUploader, { FileUploader$ChangeEvent } from "sap/ui/unified/FileUploader";
import { Entry, validateEntries } from "../model/BulkValidation";

declare const sap: any;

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

    private async _loadXlsx(): Promise<any> {
        if ((window as any).XLSX) {
            return (window as any).XLSX;
        }
        return new Promise((resolve, reject) => {
            const sUrl = sap.ui.require.toUrl("com/golive/demiroren/zmmhesaptayin/thirdparty/xlsx.full.min.js");
            const oScript = document.createElement("script");
            oScript.src = sUrl;
            oScript.onload = () => resolve((window as any).XLSX);
            oScript.onerror = () => reject(new Error("XLSX kütüphanesi yüklenemedi."));
            document.head.appendChild(oScript);
        });
    }

    async onDownloadTemplate(): Promise<void> {
        try {
            const XLSX = await this._loadXlsx();
            const ws = XLSX.utils.aoa_to_sheet([
                ["Şirket Kodu", "Hesap Tayin Kategorisi", "Ana Hesap"]
            ]);
            ws["!cols"] = [
                { wch: 15 },
                { wch: 25 },
                { wch: 20 }
            ];
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "HesapTayin");
            XLSX.writeFile(wb, "Hesap_Tayin_Sablonu.xlsx");
            MessageToast.show(this.text("templateDownloaded") || "Örnek şablon indirildi.");
        } catch (error) {
            MessageBox.error(error instanceof Error ? error.message : String(error));
        }
    }

    async onExcelUpload(event: FileUploader$ChangeEvent): Promise<void> {
        const files = event.getParameter("files") as unknown as FileList | undefined;
        if (!files || !files.length) {
            return;
        }
        const file = files[0];
        const uploader = event.getSource() as FileUploader;

        this.state.setProperty("/busy", true);
        try {
            const XLSX = await this._loadXlsx();
            const buffer = await file.arrayBuffer();
            const workbook = XLSX.read(buffer, { type: "array" });
            const sheetName = workbook.SheetNames[0];
            if (!sheetName) {
                throw new Error(this.text("excelNoData"));
            }
            const sheet = workbook.Sheets[sheetName];
            const rawData = XLSX.utils.sheet_to_json(sheet) as any[];

            if (!rawData || !rawData.length) {
                throw new Error(this.text("excelNoData"));
            }

            const entries: Entry[] = [];
            for (let i = 0; i < rawData.length; i++) {
                const row = rawData[i];
                const sBukrs = String(
                    row["Şirket Kodu"] || row["Sirket Kodu"] || row["Bukrs"] || row["BUKRS"] || ""
                ).trim().toUpperCase();

                const sKnttp = String(
                    row["Hesap Tayin Kategorisi"] || row["Hesap Tayin Kat"] || row["Knttp"] || row["KNTTP"] || ""
                ).trim().toUpperCase();

                const sSaknr = String(
                    row["Ana Hesap"] || row["Saknr"] || row["SAKNR"] || ""
                ).trim();

                entries.push({ Bukrs: sBukrs, Knttp: sKnttp, Saknr: sSaknr });
            }

            const issues = validateEntries(entries);
            if (issues.length) {
                MessageBox.error(
                    issues.map((issue) => this.text(`entry_${issue.reason}`, [String(issue.row)])).join("\n")
                );
                return;
            }

            for (const entry of entries) {
                const context = this.binding().create(
                    { Bukrs: entry.Bukrs, Knttp: entry.Knttp, Saknr: entry.Saknr, IsActiveEntity: false },
                    true
                );
                context.created()?.catch(() => { /* Discard rejects */ });
                this.pending.push(context);
            }

            this.updatePending();
            MessageToast.show(this.text("excelSuccess", [String(entries.length)]));
        } catch (error) {
            MessageBox.error(error instanceof Error ? error.message : String(error));
        } finally {
            uploader.clear();
            this.state.setProperty("/busy", false);
        }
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
        for (const { context, data } of rows) {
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
