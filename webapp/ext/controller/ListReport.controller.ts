import ControllerExtension from "sap/ui/core/mvc/ControllerExtension";
import ExtensionAPI from "sap/fe/templates/ListReport/ExtensionAPI";
import XMLView from "sap/ui/core/mvc/XMLView";
import BulkEntry from "./BulkEntry.controller";
import Filter from "sap/ui/model/Filter";

/** @namespace com.golive.demiroren.zmmhesaptayin.ext.controller */
export default class ListReport extends ControllerExtension {
    declare base: { getExtensionAPI(): ExtensionAPI };
    static overrides = {
        onViewNeedsRefresh(this: ListReport, parameters: { currentTabId: string }): void {
            if (parameters.currentTabId !== "fe::CustomTab::BulkEntry") {
                return;
            }
            const api = this.base.getExtensionAPI();
            const view = api.byId("fe::CustomTab::BulkEntry--BulkEntryView") as XMLView;
            const filters = api.getFilters() as { filters?: Filter[]; search?: string } | undefined;
            (view?.getController() as BulkEntry | undefined)?.applyFilters(filters);
        }
    };
}
