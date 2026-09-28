sap.ui.define([
    "sap/ui/test/opaQunit",
    "./pages/JourneyRunner"
], function (opaTest, runner) {
    "use strict";

    function journey() {
        QUnit.module("First journey");

        opaTest("Start application", function (Given, When, Then) {
            Given.iStartMyApp();

            Then.onTheZC_MMT_HESAPTAYINList.iSeeThisPage();
            Then.onTheZC_MMT_HESAPTAYINList.onFilterBar().iCheckFilterField("Şirket Kodu");
            Then.onTheZC_MMT_HESAPTAYINList.onFilterBar().iCheckFilterField("Hesap Tayin Kategorisi");
            Then.onTheZC_MMT_HESAPTAYINList.onTable().iCheckColumns(7, {"Bukrs":{"header":"Şirket Kodu"},"Knttp":{"header":"Hesap Tayin Kategorisi"},"Saknr":{"header":"Ana Hesap"},"CreatedBy":{"header":"Created By"},"LastChangedBy":{"header":"Changed By"},"LocalLastChangedAt":{"header":"Changed On"},"LastChangedAt":{"header":"Changed On"}});

        });


        opaTest("Navigate to ObjectPage", function (Given, When, Then) {
            // Note: this test will fail if the ListReport page doesn't show any data
            
            When.onTheZC_MMT_HESAPTAYINList.onFilterBar().iExecuteSearch();
            
            Then.onTheZC_MMT_HESAPTAYINList.onTable().iCheckRows();

            When.onTheZC_MMT_HESAPTAYINList.onTable().iPressRow(0);
            Then.onTheZC_MMT_HESAPTAYINObjectPage.iSeeThisPage();

        });

        opaTest("Teardown", function (Given, When, Then) { 
            // Cleanup
            Given.iTearDownMyApp();
        });
    }

    runner.run([journey]);
});