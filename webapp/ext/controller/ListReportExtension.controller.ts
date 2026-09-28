import ControllerExtension from "sap/ui/core/mvc/ControllerExtension";
import Dialog from "sap/m/Dialog";
import Button from "sap/m/Button";
import Label from "sap/m/Label";
import Input from "sap/m/Input";
import VBox from "sap/m/VBox";
import HBox from "sap/m/HBox";
import Text from "sap/m/Text";
import MessageBox from "sap/m/MessageBox";
import MessageToast from "sap/m/MessageToast";
import Context from "sap/ui/model/odata/v4/Context";
import ODataModel from "sap/ui/model/odata/v4/ODataModel";
import View from "sap/ui/core/mvc/View";
import { ButtonType } from "sap/m/library";
import FileUploader from "sap/ui/unified/FileUploader";

declare const sap: any;

interface IExcelRow {
    Bukrs: string;
    Knttp: string;
    Saknr: string;
}

/**
 * @namespace com.golive.demiroren.zmmhesaptayin.ext.controller
 */
export default class ListReportExtension extends ControllerExtension {
    private _oDialog?: Dialog;
    private _oInputBukrs?: Input;
    private _oInputKnttp?: Input;
    private _oInputSaknr?: Input;

    private _oUploadDialog?: Dialog;
    private _oFileUploader?: FileUploader;

    /* =========================================================== */
    /* Tekli Kayıt Ekleme                                          */
    /* =========================================================== */

    public onCustomCreate(): void {
        if (!this._oDialog) {
            this._oInputBukrs = new Input({
                maxLength: 4,
                placeholder: "Şirket Kodu (Örn: 1000)"
            });

            this._oInputKnttp = new Input({
                maxLength: 1,
                placeholder: "Hesap Tayin Kategorisi (Örn: K)"
            });

            this._oInputSaknr = new Input({
                maxLength: 10,
                placeholder: "Ana Hesap (Örn: 0070000000)"
            });

            this._oDialog = new Dialog({
                title: "Yeni Hesap Tayini",
                contentWidth: "350px",
                content: [
                    new VBox({
                        items: [
                            new Label({ text: "Şirket Kodu", required: true }),
                            this._oInputBukrs,
                            new Label({ text: "Hesap Tayin Kategorisi", required: true }),
                            this._oInputKnttp,
                            new Label({ text: "Ana Hesap", required: true }),
                            this._oInputSaknr
                        ]
                    }).addStyleClass("sapUiSmallMargin")
                ],
                beginButton: new Button({
                    type: ButtonType.Emphasized,
                    text: "Kaydet",
                    press: () => this._onSave()
                }),
                endButton: new Button({
                    text: "İptal",
                    press: () => this._oDialog?.close()
                })
            });

            const oView = (this as any).base.getView() as View;
            oView.addDependent(this._oDialog);
        }

        // Alanları temizle
        this._oInputBukrs?.setValue("");
        this._oInputKnttp?.setValue("");
        this._oInputSaknr?.setValue("");

        this._oDialog.open();
    }

    private async _onSave(): Promise<void> {
        const sBukrs = (this._oInputBukrs?.getValue() || "").trim().toUpperCase();
        const sKnttp = (this._oInputKnttp?.getValue() || "").trim().toUpperCase();
        const sSaknr = (this._oInputSaknr?.getValue() || "").trim();

        if (!sBukrs || !sKnttp || !sSaknr) {
            MessageBox.error("Lütfen tüm zorunlu alanları (Şirket Kodu, Hesap Tayin Kategorisi, Ana Hesap) doldurunuz!");
            return;
        }

        this._oDialog?.setBusy(true);

        try {
            const oBase = (this as any).base;
            const oExtensionAPI = oBase.getExtensionAPI();
            const oView = oBase.getView() as View;
            const oModel = oView.getModel() as ODataModel;

            const oListBinding = oModel.bindList("/ZC_MMT_HESAPTAYIN");

            const oNewContext = (await oExtensionAPI.getEditFlow().createDocument(oListBinding, {
                creationMode: "Inline",
                data: {
                    Bukrs: sBukrs,
                    Knttp: sKnttp,
                    Saknr: sSaknr
                }
            })) as Context;

            await oExtensionAPI.getEditFlow().saveDocument(oNewContext);

            this._oDialog?.close();
            MessageToast.show("Kayıt başarıyla oluşturuldu.");
            await oExtensionAPI.refresh();
        } catch (error: any) {
            MessageBox.error(error?.message || "Kayıt oluşturulurken bir hata oluştu.");
        } finally {
            this._oDialog?.setBusy(false);
        }
    }

    /* =========================================================== */
    /* Excel ile Toplu Yükleme ve Şablon İndirme                   */
    /* =========================================================== */

    public onExcelUpload(): void {
        if (!this._oUploadDialog) {
            this._oFileUploader = new FileUploader({
                width: "100%",
                placeholder: "Excel dosyası seçiniz (.xlsx)...",
                fileType: ["xlsx", "xls"],
                sameFilenameAllowed: true
            });

            const oDownloadBtn = new Button({
                text: "Örnek Şablonu İndir",
                icon: "sap-icon://excel-attachment",
                type: ButtonType.Default,
                press: () => this._downloadTemplate()
            });

            this._oUploadDialog = new Dialog({
                title: "Excel ile Toplu Hesap Tayini Yükleme",
                contentWidth: "420px",
                content: [
                    new VBox({
                        items: [
                            new Text({
                                text: "1. Aşağıdaki butona tıklayarak örnek Excel şablonunu indirin ve verilerinizi doldurun."
                            }),
                            new HBox({
                                items: [oDownloadBtn]
                            }).addStyleClass("sapUiSmallMarginTopBottom"),
                            new Text({
                                text: "2. Doldurduğunuz Excel dosyasını seçip 'Yükle ve Kaydet' butonuna basın:"
                            }),
                            this._oFileUploader
                        ]
                    }).addStyleClass("sapUiSmallMargin")
                ],
                beginButton: new Button({
                    type: ButtonType.Emphasized,
                    text: "Yükle ve Kaydet",
                    press: () => this._onProcessExcel()
                }),
                endButton: new Button({
                    text: "İptal",
                    press: () => this._oUploadDialog?.close()
                })
            });

            const oView = (this as any).base.getView() as View;
            oView.addDependent(this._oUploadDialog);
        }

        this._oFileUploader?.clear();
        this._oUploadDialog.open();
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

    private async _downloadTemplate(): Promise<void> {
        try {
            const XLSX = await this._loadXlsx();

            const ws = XLSX.utils.aoa_to_sheet([
                ["Şirket Kodu", "Hesap Tayin Kategorisi", "Ana Hesap"]
            ]);

            // Sütun genişlikleri ayarla
            ws["!cols"] = [
                { wch: 15 }, // Şirket Kodu
                { wch: 25 }, // Hesap Tayin Kategorisi
                { wch: 20 }  // Ana Hesap
            ];

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Hesap_Tayin_Sablon");
            XLSX.writeFile(wb, "Hesap_Tayin_Sablonu.xlsx");

            MessageToast.show("Örnek şablon indirildi.");
        } catch (error: any) {
            MessageBox.error("Şablon oluşturulurken hata: " + (error?.message || error));
        }
    }

    private async _onProcessExcel(): Promise<void> {
        const oDomUploader = this._oFileUploader?.getDomRef("fu") as HTMLInputElement;
        const oFile = oDomUploader?.files?.[0];

        if (!oFile) {
            MessageBox.error("Lütfen yüklenecek bir Excel dosyası seçiniz!");
            return;
        }

        this._oUploadDialog?.setBusy(true);

        try {
            const XLSX = await this._loadXlsx();
            const aBuffer = await oFile.arrayBuffer();
            const oWorkbook = XLSX.read(aBuffer, { type: "array" });

            const sFirstSheetName = oWorkbook.SheetNames[0];
            if (!sFirstSheetName) {
                throw new Error("Excel dosyasında sayfa bulunamadı!");
            }

            const oWorksheet = oWorkbook.Sheets[sFirstSheetName];
            const aRawData = XLSX.utils.sheet_to_json(oWorksheet) as any[];

            if (!aRawData || aRawData.length === 0) {
                throw new Error("Seçilen Excel dosyasında veri satırı bulunamadı!");
            }

            // Satırları doğrula ve dönüştür
            const aValidRows: IExcelRow[] = [];
            for (let i = 0; i < aRawData.length; i++) {
                const row = aRawData[i];
                const iRowNum = i + 2; // Başlık satırı 1 olduğu için satır 2'den başlar

                const sBukrs = String(
                    row["Şirket Kodu"] || row["Sirket Kodu"] || row["Bukrs"] || row["BUKRS"] || ""
                ).trim().toUpperCase();

                const sKnttp = String(
                    row["Hesap Tayin Kategorisi"] || row["Hesap Tayin Kat"] || row["Knttp"] || row["KNTTP"] || ""
                ).trim().toUpperCase();

                const sSaknr = String(
                    row["Ana Hesap"] || row["Saknr"] || row["SAKNR"] || ""
                ).trim();

                // Boş alan kontrolü
                if (!sBukrs || !sKnttp || !sSaknr) {
                    throw new Error(
                        `Satır ${iRowNum} hatalı: Şirket Kodu, Hesap Tayin Kategorisi veya Ana Hesap alanı boş bırakılamaz!`
                    );
                }

                // Uzunluk kontrolleri
                if (sBukrs.length > 4) {
                    throw new Error(`Satır ${iRowNum} hatalı: Şirket Kodu (${sBukrs}) en fazla 4 karakter olabilir!`);
                }
                if (sKnttp.length > 1) {
                    throw new Error(`Satır ${iRowNum} hatalı: Hesap Tayin Kategorisi (${sKnttp}) en fazla 1 karakter olabilir!`);
                }
                if (sSaknr.length > 10) {
                    throw new Error(`Satır ${iRowNum} hatalı: Ana Hesap (${sSaknr}) en fazla 10 karakter olabilir!`);
                }

                aValidRows.push({
                    Bukrs: sBukrs,
                    Knttp: sKnttp,
                    Saknr: sSaknr
                });
            }

            // Backend servisine kaydet
            const oBase = (this as any).base;
            const oExtensionAPI = oBase.getExtensionAPI();
            const oView = oBase.getView() as View;
            const oModel = oView.getModel() as ODataModel;
            const oListBinding = oModel.bindList("/ZC_MMT_HESAPTAYIN");

            let iSuccessCount = 0;
            for (const item of aValidRows) {
                const oNewContext = (await oExtensionAPI.getEditFlow().createDocument(oListBinding, {
                    creationMode: "Inline",
                    data: {
                        Bukrs: item.Bukrs,
                        Knttp: item.Knttp,
                        Saknr: item.Saknr
                    }
                })) as Context;

                await oExtensionAPI.getEditFlow().saveDocument(oNewContext);
                iSuccessCount++;
            }

            this._oUploadDialog?.close();
            MessageBox.success(`Tebrikler! Toplam ${iSuccessCount} adet kayıt başarıyla sisteme yüklendi.`);
            await oExtensionAPI.refresh();
        } catch (error: any) {
            MessageBox.error(error?.message || "Excel yüklenirken bir hata oluştu.");
        } finally {
            this._oUploadDialog?.setBusy(false);
        }
    }
}
