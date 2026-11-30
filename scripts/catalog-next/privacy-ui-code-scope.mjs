import {createHash} from 'node:crypto';

/** Owner-requested removal of retired analytics/advertising and counter styling.
 * The final reviewed commit and every changed blob are fixed before publication.
 * This is separate from the historical Japan profiles and their protected paths. */
export const PRIVACY_UI_RETAINED_RUNTIME = 'cf0f5c07cb33ca77d9ef3f0129d1ffb8cf1dcc11';
export const PRIVACY_UI_RETAINED_IMAGE = 'sha256:b8c94846facce7815ab17ef960fef81e16309d233bd4cfe4c1618490dadfb096';
// Exact reviewed GitHub commit; new files and deletions retain explicit null sides.
export const PRIVACY_UI_REVIEWED_FILES = Object.freeze([
  {
    "path": ".github/workflows/ci.yml",
    "beforeMode": "100644",
    "beforeSha256": "6d2d1dc0ca45c3969d863253c58834f8f13623a527433a3652ff95bd26d009d3",
    "afterMode": "100644",
    "afterSha256": "8d49fe1bffe8341d1316fc10e496e9fcfeb322faf1a695ba4fba521b64aedaf2"
  },
  {
    "path": ".github/workflows/crm-telegram-delivery.yml",
    "beforeMode": "100644",
    "beforeSha256": "b9758a8e3ca3945fb262c8f847e2d668225585209002222646e9b3a083902213",
    "afterMode": "100644",
    "afterSha256": "0b3cbf07743f7b96d25d8c318f8d247ad7ec8a601bd41783bea51ae58b1d09b5"
  },
  {
    "path": ".github/workflows/verify-autobot.yml",
    "beforeMode": "100644",
    "beforeSha256": "4e134dcfba45e7383f6fcc468f786bf1cb1e21ca0089c2fa51dae1281d23e8fb",
    "afterMode": "100644",
    "afterSha256": "7568d80ad8ceeb237693878b4f190e9c020f159eb3269b905df43cb0da6b8020"
  },
  {
    "path": ".github/workflows/verify-metrika-leads.yml",
    "beforeMode": "100644",
    "beforeSha256": "2250e31c464af652a31f142317388eb338e02ec54619a8e8a112572047685912",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": ".github/workflows/yandex-direct-feed.yml",
    "beforeMode": "100644",
    "beforeSha256": "8008bd7f8ecfab4425d5d7b03a664bf2ccb5c74e612001bfde273b0b1016fbba",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/app/(crm)/api/crm/analytics/route.ts",
    "beforeMode": "100644",
    "beforeSha256": "c633681ffd59b0eb80ae3b0f9179c43a91a21ab364300c8a3470c77047f7c925",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/app/(crm)/api/crm/settings/metrika/route.ts",
    "beforeMode": "100644",
    "beforeSha256": "1fce27bd20b07991fabc5b768360194ddc46e37ee39fa2095ef21bee3c9be22f",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/app/(crm)/crm-responsive.css",
    "beforeMode": "100644",
    "beforeSha256": "defcfde55009016143c501b4e98bd9445eadfdaafc23c7e08a23fb8d51f8d28d",
    "afterMode": "100644",
    "afterSha256": "159c257ffa85bfe9c594d512f0bed67d21b9b78912e6aa4c72b85850660d83f9"
  },
  {
    "path": "apps/web/app/(crm)/crm/leads/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "afa34bec2ec0a9b7f8e0226f0291c80506a43793cef8a36c82608949d50f92ba",
    "afterMode": "100644",
    "afterSha256": "a216522d294dca6882018692219bdb7bdb459d16ac6c2e2f6f4adae94716f35c"
  },
  {
    "path": "apps/web/app/(crm)/crm/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "78de1ae27c4b6e697598aa2a461445aec8eac2e389917d5456151494666e154f",
    "afterMode": "100644",
    "afterSha256": "b43d30edc6e623c368b32b9e0d5672b6895a9405a9a0589faf704b9a0822ada3"
  },
  {
    "path": "apps/web/app/(crm)/crm/settings/metrika/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "ccea6ba2a8b51125c37233e57479c0a6de340548fe5c7fa0042702302447b8c8",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/app/(crm)/crm/site/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "0a89fcc86c4f552d70b7dabd733c9ab5ae95db2f96d2d69dcb34575e66f36ec2",
    "afterMode": "100644",
    "afterSha256": "327d1ff9e6d1f5fa00ed3686d13c588140dda2abcd9ebe7143510e28681e632f"
  },
  {
    "path": "apps/web/app/(public)/api/privacy-request/route.ts",
    "beforeMode": "100644",
    "beforeSha256": "19124743f49fabf1f6048ab031f1d838bd0941e20ddc62448fcf9509edd1d91a",
    "afterMode": "100644",
    "afterSha256": "64b830fbd5b57877b614695f2a4eb65d69c08546f5d2052ffec06f61a337982a"
  },
  {
    "path": "apps/web/app/(public)/cars/offer/[id]/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "52c384f2048a7e950ce58527cd8421cc7d2ffdd851f01a1d01b7b32b779ccd8d",
    "afterMode": "100644",
    "afterSha256": "dd74211f6b1e8f083e87044beeff05535aa613f39e44bdcb2d5005af32d22cf9"
  },
  {
    "path": "apps/web/app/(public)/consent/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "f7b951a2f5153343906f2e8b925c479fcf05a895cb0ae03a8500c6ffb4560287",
    "afterMode": "100644",
    "afterSha256": "2ec5330c3c188e3eb19d25ba04040808be31902aa3e6dcdb029cf93cb04280f4"
  },
  {
    "path": "apps/web/app/(public)/cookies/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "7c4da6764498cffab6eda4b58417c1628fc5c18b6de0b3d88c26e73b2e6031f4",
    "afterMode": "100644",
    "afterSha256": "4ca4b453b57c0bebf8b2d14d992addd6ee02b894fe0df754654608c4d81ae412"
  },
  {
    "path": "apps/web/app/(public)/feeds/yandex-auto/[file]/route.ts",
    "beforeMode": "100644",
    "beforeSha256": "2988bd18746a9117f2e6dd71c29574b7e29a9d1132e91866c65fd9d2f5ea24b7",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/app/(public)/layout.tsx",
    "beforeMode": "100644",
    "beforeSha256": "b1523b5246e1cc891232d94fbd07237eb6e10a9f1d36161b4e327844b39f47b7",
    "afterMode": "100644",
    "afterSha256": "0c16dc9c83c7fcb40587a13f7abd80a63dcbb6aaabb7db324b2b43658283f4ba"
  },
  {
    "path": "apps/web/app/(public)/terms/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "b283413d90fb2a70f93fc5d51071c11172856ee03cc4d0db1111869e4be4628b",
    "afterMode": "100644",
    "afterSha256": "125947dc77502b57f0c3ef7e033670a97c33ed32704d932374a2c6d12bc4bd32"
  },
  {
    "path": "apps/web/components/analytics/AnalyticsChoiceNotice.tsx",
    "beforeMode": "100644",
    "beforeSha256": "57f6c43e350593f406d79f0fa70cdf8580818e21a7794ec8e46b94ce1890b6b1",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/components/analytics/ConsentMetrika.tsx",
    "beforeMode": "100644",
    "beforeSha256": "f6b1d560d25a112f8a25a988f701f510ab8bf9a4799903bca420c5c0a30faafc",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/components/analytics/YandexMetrikaRouteTracker.tsx",
    "beforeMode": "100644",
    "beforeSha256": "e81f7db56a6af6853b6180c3d1ede586c3b705433b4d855c83ffcdc54f9bdfa2",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/components/autobot/Autobot.tsx",
    "beforeMode": "100644",
    "beforeSha256": "2a5e03851998b5b8931849cbccd7e21b48bc14c44a228d84e987af73507037f9",
    "afterMode": "100644",
    "afterSha256": "d731be2b71222f65d996bc66e633b83ed3f8bb45004d890bed3f584f7a9c6ed2"
  },
  {
    "path": "apps/web/components/catalog/CatalogFilters.tsx",
    "beforeMode": "100644",
    "beforeSha256": "19d786599f98c71569513da4eccf698cedba2a60aeea870151c04b122e0e4311",
    "afterMode": "100644",
    "afterSha256": "574d0597a66a2e8fb87ad0fe82c85649e03d9d459d59d16b3426ff81dd99f6e3"
  },
  {
    "path": "apps/web/components/catalog/CatalogHelpForm.tsx",
    "beforeMode": "100644",
    "beforeSha256": "21dc848579a4d347d15e0f1cb1e936b6c635db0e642a8dae5fff29359717a8c9",
    "afterMode": "100644",
    "afterSha256": "826234fc660c30ec56eede3c8eca0374272b925c4f4b2e830b2475e4829ef3b7"
  },
  {
    "path": "apps/web/components/catalog/JapanCatalogCount.tsx",
    "beforeMode": "100644",
    "beforeSha256": "fb7c1c80142f27599411813cb4e0d014fa353f1a0a92321425ae6c83195f3f72",
    "afterMode": "100644",
    "afterSha256": "ed8dacb3d83f2c0289b7d0146622b1a64634673041da9d1e8e937d0b71da4576"
  },
  {
    "path": "apps/web/components/catalog/MarketResultCount.tsx",
    "beforeMode": "100644",
    "beforeSha256": "198e09ac98c4caea83ab41a12dd5db5b4ed37790e614e6ba1fdffbdad79837f8",
    "afterMode": "100644",
    "afterSha256": "503e5c3f839c4bc7185dcc88ece59510a65827ebb8d2a521e191bc9cd0ac9046"
  },
  {
    "path": "apps/web/components/catalog/OfferLeadForm.tsx",
    "beforeMode": "100644",
    "beforeSha256": "0ba2b344074332adc9ac85a75384c9969f0ba8b71f97f4be20471fd096031aef",
    "afterMode": "100644",
    "afterSha256": "672134db54ecb5fa26646d31bedcd4e3de2c37c867546f607c243b26e8ea0bbb"
  },
  {
    "path": "apps/web/components/catalog/catalog-sidebar.css",
    "beforeMode": "100644",
    "beforeSha256": "d957ff2a67618916bb882726174f3b6adac6ac5a139421353392ca573772bc60",
    "afterMode": "100644",
    "afterSha256": "d092eb5fd4da027446e7ed16bf6296b92d14711fb1dcaa6b498ffcb7c7669298"
  },
  {
    "path": "apps/web/components/crm/ActivityFeed.tsx",
    "beforeMode": "100644",
    "beforeSha256": "5b0dbd3e3e3036721f0b01454a571125405355e348fd2d7f38fc4f0b1d6d98e4",
    "afterMode": "100644",
    "afterSha256": "4919fee9ea4fd15de0464d8b9c3cfb7263cf2a48fb0d6f927e4f4faf3ec63669"
  },
  {
    "path": "apps/web/components/crm/CrmLeadCard.tsx",
    "beforeMode": "100644",
    "beforeSha256": "f30f1ecc2f5a8e670db5242e588b2668238fcae6f4f7dab99524b29a8e9240d7",
    "afterMode": "100644",
    "afterSha256": "deb8358cc90b5cc4e39b6a1796c6ab3dcf37255a96388448b74672c6f3e7a2eb"
  },
  {
    "path": "apps/web/components/crm/LeadActions.tsx",
    "beforeMode": "100644",
    "beforeSha256": "cf961c0199de0dffdc40ae44f432006ea4761cf49f7bd042e2a503e4c2335c89",
    "afterMode": "100644",
    "afterSha256": "f20d1df24a029874c3f5c530d0a94021818fc5ff86dee1f093f7d0f68933fdb6"
  },
  {
    "path": "apps/web/components/crm/LeadBoard.tsx",
    "beforeMode": "100644",
    "beforeSha256": "d40b673f4de88e4e60cebc95512c756ed4315c1a053b657c0562dd1959849c9f",
    "afterMode": "100644",
    "afterSha256": "e6aae9298fb9fc84803b3bd553fb0185bf206f37717b57095b46a6b279c47ad3"
  },
  {
    "path": "apps/web/components/crm/LeadStatusHelp.tsx",
    "beforeMode": "100644",
    "beforeSha256": "3a18df8a3503d860cf67706f83e82ed9fa8ba7cceb9f6fe7e5429b3afe0a8888",
    "afterMode": "100644",
    "afterSha256": "4319fbe377fab380b8f369dec8255814e457f64e1456d02bf138673ebc7df00b"
  },
  {
    "path": "apps/web/components/crm/SiteAnalytics.tsx",
    "beforeMode": "100644",
    "beforeSha256": "2ff308cb020167a43844bd6e98c6400fece7d263a39e45df21263568df7fffd4",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/components/crm/StaffPermissions.tsx",
    "beforeMode": "100644",
    "beforeSha256": "720ef0f399bac324397a75a81780dc362bcb5e19bbf0c1a359cc5d2fdf1aa861",
    "afterMode": "100644",
    "afterSha256": "bd55a7e4d9f5fa73240e58d971498be908d228a235630b14b8095ef3ad4ef334"
  },
  {
    "path": "apps/web/components/crm/settings/MetrikaSettings.tsx",
    "beforeMode": "100644",
    "beforeSha256": "bf66b6566346acad106cd0378e8499fe8bafeb21db151565ee27ac5a5d24f886",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/components/dealers/DealerLeadActions.tsx",
    "beforeMode": "100644",
    "beforeSha256": "35048f51fdd07d32a761e2331e8425d23354f5f1a5c2aef26eb3c07c84c104b5",
    "afterMode": "100644",
    "afterSha256": "39c54210f0c40829f91ccaf31744b8b4c28cb49f9b35dab2062b63d56294bc52"
  },
  {
    "path": "apps/web/components/dealers/DealerRequestContent.tsx",
    "beforeMode": "100644",
    "beforeSha256": "8b4add9e87d8fcb0d09c48b82c5b68cac07bc9e183aa35f85627954727471c41",
    "afterMode": "100644",
    "afterSha256": "f114e10117885511967e9a4126d88ebbfed3a54f05d3ce6437a364565a48bb76"
  },
  {
    "path": "apps/web/components/home/HomePageClient.tsx",
    "beforeMode": "100644",
    "beforeSha256": "1ec99b3b7fca51b4ac90ce8327937aeb3b313d1ac73db73b159ac0a166aa94ef",
    "afterMode": "100644",
    "afterSha256": "7876f966e50cd652b6c89d555a8d76044a179b09f6dc3c01e329846ae78f42f8"
  },
  {
    "path": "apps/web/components/layout/PublicLegalFooter.tsx",
    "beforeMode": "100644",
    "beforeSha256": "67bbede7cea1e66dd93c4c5e4f8425f8da5caee8a33d92d8bf6f6e2b645921f1",
    "afterMode": "100644",
    "afterSha256": "f0d50f50f4560cc60de2857ebbc1176a51258219b443da8ff4c7957a7693b76e"
  },
  {
    "path": "apps/web/components/leads/PhoneInput.tsx",
    "beforeMode": "100644",
    "beforeSha256": "97badabb17c51e5f3134f262f2b44f2ea213f4f6dcc30a8a2c17f079f1a50983",
    "afterMode": "100644",
    "afterSha256": "8f78eb9487731c9ba06dc6d49a983b9929ac053bc3785add828cf49546e6cded"
  },
  {
    "path": "apps/web/components/leads/PublicLeadCapture.tsx",
    "beforeMode": "100644",
    "beforeSha256": "98816fd475d6812232dab9d30491a8894d6665daab3692226572f5460e8befd2",
    "afterMode": "100644",
    "afterSha256": "d90e270c11262175f2bd1b257d6667707dfc4a33528a7fc1db4466ad320fdada"
  },
  {
    "path": "apps/web/components/leads/PublicLeadCaptureV2.tsx",
    "beforeMode": "100644",
    "beforeSha256": "2e9c917a3270156cb85c01c3ded34b8e8baacb632a66741fd994802cb4de6107",
    "afterMode": "100644",
    "afterSha256": "ffbbc87d23ed5d882740a998df07ee843ca26b958c252ca9684faf3673c67361"
  },
  {
    "path": "apps/web/components/results/LeadForm.tsx",
    "beforeMode": "100644",
    "beforeSha256": "f25407ca2b90ef7569973604b45f28aefb663070f5abc262d0ebd5bd3ddaa2d7",
    "afterMode": "100644",
    "afterSha256": "323e1cb9d6c0e75c4ec22e2099ab178c09b018691b95ecaf5713e73614388f73"
  },
  {
    "path": "apps/web/lib/attribution.ts",
    "beforeMode": "100644",
    "beforeSha256": "ad9f1b35f0b3387e5a471e1314336bf64739e1127b4793eafcc0fe92553f7689",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/catalog/offer-metadata.ts",
    "beforeMode": "100644",
    "beforeSha256": "cbffecebfbd24e35ca5f0147df19788270be8f4f3d43f4912acc3c7e7310cc2c",
    "afterMode": "100644",
    "afterSha256": "99b98616f4ba0f1eb6fa574aa4a900b40d160f6225a293c4bbdf17c5ebe32e45"
  },
  {
    "path": "apps/web/lib/catalog/offer-share.ts",
    "beforeMode": "100644",
    "beforeSha256": "60803953b396e748d41944aff35f6ac00e44fbc7d6600369525d27a3039436e9",
    "afterMode": "100644",
    "afterSha256": "8095d32b5c15b7dac38f626b121a371d2bf0ce9d0b1cf034f8981a76eb4ce20e"
  },
  {
    "path": "apps/web/lib/catalog/yandex-direct-feed.ts",
    "beforeMode": "100644",
    "beforeSha256": "d369bf563360185de771d6b59288072cd247335ee8d008e07f17d83b3a0e4874",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/catalog/yandex-direct-scenario.ts",
    "beforeMode": "100644",
    "beforeSha256": "ffc0034fb693840ebd69e9e32b5a9ee2d0bde3587cc1d882fbae6c3a60408169",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/crm-permissions.ts",
    "beforeMode": "100644",
    "beforeSha256": "b790b74bde7b49b9fd2b1944b0694e187dca1cdf5d578b395541c1df7bf50632",
    "afterMode": "100644",
    "afterSha256": "d5daaa6c7c4aefcbd418db6629ebe4c883652cddc3b21f9b59fb395311a69956"
  },
  {
    "path": "apps/web/lib/crm.ts",
    "beforeMode": "100644",
    "beforeSha256": "6c4f6e42ddabf8e9cf8dd14d65b90319952dc56411cb0591445574bd5fd0d1f8",
    "afterMode": "100644",
    "afterSha256": "5a17e44be8bd092675f1da6efc672655b9ca6c5d0793d7dd1ebcf090c9600343"
  },
  {
    "path": "apps/web/lib/lead-intake.ts",
    "beforeMode": "100644",
    "beforeSha256": "c5b387580edeff508981aec062302daf92ccb77c89ec8d78e85a7d844b4c36d3",
    "afterMode": "100644",
    "afterSha256": "a0c5566bb65cf173e3024fc3b8cc10fd5918347c066fbb4a0e5bdec74c48e125"
  },
  {
    "path": "apps/web/lib/lead-submit-client.ts",
    "beforeMode": "100644",
    "beforeSha256": "fd965ae5baea3fb1f881962e91e1c1c296218228a6bee08e92e71c0ddeb4dae0",
    "afterMode": "100644",
    "afterSha256": "af402a3141a6e29719f070489f3b8e344024d66e7037c614be444fde5a445f59"
  },
  {
    "path": "apps/web/lib/metrika-client.ts",
    "beforeMode": "100644",
    "beforeSha256": "a631c9d3968f3ebcc739e4d733127c2268271917c5ef8e2f0f502624586257f4",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/metrika-crm.ts",
    "beforeMode": "100644",
    "beforeSha256": "ad8ccf831586cc205fa1976e387ee0ff17179b2847742426dbb45cdd2fe26e37",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/metrika-pageviews.ts",
    "beforeMode": "100644",
    "beforeSha256": "1d3de761bfa2c4e1f34e6a4a83387c966b4000c758a7cb1653b3f6ca3a4d076e",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/metrika-reports.ts",
    "beforeMode": "100644",
    "beforeSha256": "89b526ea48ca719247141f88f306bbe8562c608f1b5d3058b52dd29e6bdfa08b",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/privacy-consent.ts",
    "beforeMode": "100644",
    "beforeSha256": "efc698106ef17a3ddcb4c7c89030a634cc65e260b2991a1783cd5df8fe583c6d",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/privacy-documents.ts",
    "beforeMode": "100644",
    "beforeSha256": "53b5922c29a49455ecccd18ee08ba32077586a1584eecbdec37000ac73ecda5b",
    "afterMode": "100644",
    "afterSha256": "558798416c1add79ae14d1f697c260c1d102e2c70f973a6a3da68c85f2183a2f"
  },
  {
    "path": "docs/advertising/yandex-direct-feed.md",
    "beforeMode": "100644",
    "beforeSha256": "2866d85ccdca33eef8ae13dd953c903abb1cb98e900623d1c75e55fe4b7e4dfb",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "docs/integrations/metrika-crm.md",
    "beforeMode": "100644",
    "beforeSha256": "a9123071887d6a3259099ce3e767b9010d8c5dec98e56caf978e83b421afdc06",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "scripts/crm-metrika-delivery.ts",
    "beforeMode": "100644",
    "beforeSha256": "06eb1755d58e0bac9d7450f790cc8f675b0c134ce29b85bff6b10d1f7af5d8bd",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "scripts/publish-yandex-direct-feed.mjs",
    "beforeMode": "100644",
    "beforeSha256": "dc7b2509ebcad99aa342ef0f14c91be72971f52d6ded68c5f6286dcd95ce5165",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "scripts/verify-lead-recovery.ts",
    "beforeMode": "100644",
    "beforeSha256": "2900bb1ba5a5e2c919c7c0a01788fdc5fa7070aa160c54c646ae23b126ca9ee2",
    "afterMode": "100644",
    "afterSha256": "7f3bcb2d141621923467aff4772abd75a6e314b16d522546955c10580d9fa9da"
  },
  {
    "path": "tests/browser/analytics-choice-fixture.tsx",
    "beforeMode": "100644",
    "beforeSha256": "e2368fdfde94e984c85cc6f00ec6182cbefd2104c78087785555202201048876",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "tests/browser/analytics-choice.mjs",
    "beforeMode": "100644",
    "beforeSha256": "9e7abee341d79cc7980686c572f807dcb037928edf14fd191362f2b048cd3f4b",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "tests/browser/catalog-sidebar-check.mjs",
    "beforeMode": "100644",
    "beforeSha256": "3c4bbcbae899572dd4e55098f5878c561031870440b6b45748bc023ff21d7a6a",
    "afterMode": "100644",
    "afterSha256": "0b48cdaa704f09fb1f399ef691602556a46413b3a764788b65b467db32c80c12"
  },
  {
    "path": "tests/browser/crm-mobile-layout.mjs",
    "beforeMode": "100644",
    "beforeSha256": "a8ba860568200963900439bb29b32ffab18ce4c1bae4c6f65d4bd878710cd601",
    "afterMode": "100644",
    "afterSha256": "05a3a5ddfd980f3c74033e1d8f1bdc73f2648b6841efad57f602d1c5fa777b96"
  },
  {
    "path": "tests/browser/metrika-fixture.tsx",
    "beforeMode": "100644",
    "beforeSha256": "645cee1a8bdcb0b09f0169f6bf5c77ef2072b75a6df91852a4e19b274545bb6e",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "tests/browser/metrika.mjs",
    "beforeMode": "100644",
    "beforeSha256": "82845049296b6507313c303bdca197052d644fd7a16aa5e66d27f72dbfc46458",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "tests/browser/qr-gallery-preview.mjs",
    "beforeMode": "100644",
    "beforeSha256": "6c7ae6a327109544b236750627bc3143d639e6c6a8c28cb98fea3a6127a4cc3a",
    "afterMode": "100644",
    "afterSha256": "97b80467b82231d31a887f3dbc4185b4595f9d5487f752522d91c1861bfc59fa"
  },
  {
    "path": "tests/browser/review-management.mjs",
    "beforeMode": "100644",
    "beforeSha256": "deddb768184a2f77facb76d53ada0f4afc0bfc46f8fd3016f038f7d8b7b477b2",
    "afterMode": "100644",
    "afterSha256": "8d3b98deb40f17e25d246774694df1eaa5697ac13af024f110699600c2c6787b"
  },
  {
    "path": "tests/browser/site-chat.mjs",
    "beforeMode": "100644",
    "beforeSha256": "6cc513da440a35f67fe76c6753b46e88a27bb2944a6862331a377d9dde326306",
    "afterMode": "100644",
    "afterSha256": "be3a3853ccc0d1df46cf530b4a17bfd4454da7fb49e6c41c149c35073dd54eee"
  },
  {
    "path": "tests/catalog-editable-power-scenario.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "76963e0cb49d23db7e48b52a695c4a21029aa97393a6fadc08de71d83683531f",
    "afterMode": "100644",
    "afterSha256": "dc92cfd40fc1579112bdf1061125b1e6bffecae08fe2ec4681fc330b829c3b29"
  },
  {
    "path": "tests/crm-new-section-access.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "c32ac3aba360e4046d92125bb9bb80a7c6ee0bf62e5fe141c7ac53987d92b037",
    "afterMode": "100644",
    "afterSha256": "b20595e2b33bb63166bf57784619ee47997abc3f62c44b7b6db9938899e037f3"
  },
  {
    "path": "tests/crm-staff-permissions-route.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "16cf0e5a39901e125336de6c62ed53c923324015095e80b6f4ead153fbf8b0f6",
    "afterMode": "100644",
    "afterSha256": "504e1d8974f39f75bb8cf6678d0c90b9557f912ae744ec3993e229086d4ff69a"
  },
  {
    "path": "tests/dealer-document-workspace.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "29eefe1208857b2352a7196836f7ec2de8f05f639ce50ada7e7e417765a826a2",
    "afterMode": "100644",
    "afterSha256": "33aa68159d56cef316d7c14a440c99d9c7ebb26d57352c871847ea05d090d0f1"
  },
  {
    "path": "tests/lead-submit-client.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "3c534f0aafd01df3e2b4b6ef9594637feba6c3251aedc9acf0399f84e6b05808"
  },
  {
    "path": "tests/metrika-crm.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "a53fbfbd9e8ebbfd4ab259ba87b0e764d04f79c924211fee587e7f4dc7f5ffe5",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "tests/miniapp-lead-source.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "37988a39da1f30bff30a9f7684810ebd978c0baf2ee07677e625737b6ccf9cf7",
    "afterMode": "100644",
    "afterSha256": "0824a801dbe91a2bc25f636f01577427f7906b76cbe6a7cf213ff1e9c0d50b59"
  },
  {
    "path": "tests/offer-navigation-performance.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "4f39768dacd677e841391eb9ce1b4429975e94167633e4fd90f57e1ec4c9ecab",
    "afterMode": "100644",
    "afterSha256": "c7b74eb2c860330abd8d5fbe7311928df5d76b964f0fac2f579bef62e9895e0e"
  },
  {
    "path": "tests/offer-share.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "23db5c284d340d68d67e99d01ba3109c202f0167196f333c8f8018ec38638fe3",
    "afterMode": "100644",
    "afterSha256": "aabb635f6d1b0fcc3fbf745e6effe042ea7a559ca0a06e0fa7a912432881a26d"
  },
  {
    "path": "tests/privacy-consent.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "cf5e8fa5a0f5b58349c519c666c9803e4c329dcdba871fa63a3eff5938196909",
    "afterMode": "100644",
    "afterSha256": "944e8b45802a5a2d556169afc6e2f40e44a6f887c34a41275662300acec599bc"
  },
  {
    "path": "tests/privacy-routes.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "3bc83aaee1b36a34b8cb14aa8160d1bebafadc9995b80114c2214cfcffe2456b",
    "afterMode": "100644",
    "afterSha256": "bc2c93b9be0e6e84f184bd99e11427217696e45af5e99e3d8f1881a94e6a4fde"
  },
  {
    "path": "tests/reg-service-destinations.test.mjs",
    "beforeMode": "100644",
    "beforeSha256": "87cc8c0f565b1cf4a6bb3360fc4d1aec52194f92c393e7bd7d75bac9b85e3ecf",
    "afterMode": "100644",
    "afterSha256": "af8fb1979628cd3f383a744d6ac5cfa687c9c41cf978eda92cd28c3bcc2db519"
  },
  {
    "path": "tests/yandex-direct-feed.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "067ce3fb1a1a311681473ee3dfedcce8c6565dcc5c00544c0e21e7fa2189a84f",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "tests/yandex-metrika.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "1e6892c7f13a8df8805e3f6f668dd2ac279fda546a69c69e3b23244b2af5e372",
    "afterMode": null,
    "afterSha256": null
  }
].map(row => Object.freeze(row)));
export const PRIVACY_UI_EXACT_SOURCE_PROOF = Object.freeze({
  "version": 1,
  "kind": "owner-privacy-ui-source-v1",
  "retainedRuntime": "cf0f5c07cb33ca77d9ef3f0129d1ffb8cf1dcc11",
  "runtimeSha": "e7934c27983331cb51dca5aa1917341bbdca9732",
  "runtimeTree": "baf2495e9cb848f35deb596afcdc119000583e78",
  "runtimeDiffSha256": "c6e811c9119ef9ed27dcff43e59211620e89038056d96e7c4ce97c0348d82441",
  "manifestSha256": "fd566c232f7611ef39eb4ba072be3d2b689b55d67e1f585736616700f5dcd759",
  "files": 88
});
export const PRIVACY_UI_CODE_PATHS = Object.freeze(PRIVACY_UI_REVIEWED_FILES.map(row => row.path).sort());
export const PRIVACY_UI_PROTECTED_EXCEPTIONS = Object.freeze(PRIVACY_UI_CODE_PATHS.filter(name =>
  name.startsWith('apps/web/app/(crm)/') || name.startsWith('apps/web/components/site/')));
const hash = raw => createHash('sha256').update(raw).digest('hex');
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const need = (value, code) => { if (!value) throw Error('privacy_ui_' + code); };

export function isPrivacyUiProfile(plan) {
  return plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === PRIVACY_UI_RETAINED_RUNTIME
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && PRIVACY_UI_CODE_PATHS.length > 0 && Array.isArray(plan.runtimeFiles)
    && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), PRIVACY_UI_CODE_PATHS);
}

export function privacyUiSourceProofPassed(proof, plan) {
  const expected = PRIVACY_UI_EXACT_SOURCE_PROOF;
  return isPrivacyUiProfile(plan) && expected.version === 1
    && proof !== null && typeof proof === 'object' && !Array.isArray(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyPrivacyUiReviewedSource({git, plan}) {
  need(privacyUiSourceProofPassed(PRIVACY_UI_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  need(PRIVACY_UI_EXACT_SOURCE_PROOF.files === PRIVACY_UI_REVIEWED_FILES.length
    && hash(JSON.stringify(PRIVACY_UI_REVIEWED_FILES)) === PRIVACY_UI_EXACT_SOURCE_PROOF.manifestSha256,
  'reviewed_manifest');
  for (const row of PRIVACY_UI_REVIEWED_FILES) {
    for (const [prefix, revision] of [['before', plan.retainedRuntime], ['after', plan.runtimeSha]]) {
      const entry = String(await git(['ls-tree', '-z', revision, '--', ':(literal)' + row.path]));
      if (row[prefix + 'Sha256'] === null) {
        need(row[prefix + 'Mode'] === null && entry === '', 'absent_file');
      } else {
        need(['100644', '100755'].includes(row[prefix + 'Mode'])
          && entry.startsWith(row[prefix + 'Mode'] + ' blob ') && entry.endsWith('\t' + row.path + '\0')
          && entry.split('\0').length === 2, 'regular_file');
        const bytes = await git(['show', revision + ':' + row.path]);
        need(hash(bytes) === row[prefix + 'Sha256'], 'reviewed_bytes');
      }
    }
  }
  return PRIVACY_UI_EXACT_SOURCE_PROOF;
}
