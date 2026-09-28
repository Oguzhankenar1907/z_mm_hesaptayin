sap.ui.define(['sap/fe/test/ObjectPage'], function(ObjectPage) {
    'use strict';

    var CustomPageDefinitions = {
        actions: {},
        assertions: {}
    };

    return new ObjectPage(
        {
            appId: 'com.golive.demiroren.zmmhesaptayin',
            componentId: 'ZC_MMT_HESAPTAYINObjectPage',
            contextPath: '/ZC_MMT_HESAPTAYIN'
        },
        CustomPageDefinitions
    );
});