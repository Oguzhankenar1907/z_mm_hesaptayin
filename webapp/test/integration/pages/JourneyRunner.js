sap.ui.define([
    "sap/fe/test/JourneyRunner",
	"com/golive/demiroren/zmmhesaptayin/test/integration/pages/ZC_MMT_HESAPTAYINList",
	"com/golive/demiroren/zmmhesaptayin/test/integration/pages/ZC_MMT_HESAPTAYINObjectPage"
], function (JourneyRunner, ZC_MMT_HESAPTAYINList, ZC_MMT_HESAPTAYINObjectPage) {
    'use strict';

    var runner = new JourneyRunner({
        launchUrl: sap.ui.require.toUrl('com/golive/demiroren/zmmhesaptayin') + '/test/flp.html#app-preview',
        pages: {
			onTheZC_MMT_HESAPTAYINList: ZC_MMT_HESAPTAYINList,
			onTheZC_MMT_HESAPTAYINObjectPage: ZC_MMT_HESAPTAYINObjectPage
        },
        async: true
    });

    return runner;
});

