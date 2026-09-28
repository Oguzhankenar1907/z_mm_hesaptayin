sap.ui.define(['sap/fe/test/ListReport'], function(ListReport) {
    'use strict';

    var CustomPageDefinitions = {
        actions: {},
        assertions: {}
    };

    return new ListReport(
        {
            appId: 'com.golive.demiroren.zmmhesaptayin',
            componentId: 'ZC_MMT_HESAPTAYINList',
            contextPath: '/ZC_MMT_HESAPTAYIN'
        },
        CustomPageDefinitions
    );
});