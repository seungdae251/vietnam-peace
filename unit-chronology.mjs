// The references document participation in each record. Geography comes from the event's atlas entry.
export const unitChronologies = [
  {
    id: 'rok-dove-group', country: 'KR', labelKey: 'unitRokDove',
    events: [
      {eventId: 'e-kr-dove-saigon', sourceIds: ['kr-kdemo-debate', 'op-dragon-defense-statistics'], noteKey: 'unitDoveSaigon'},
    ],
  },
  {
    id: 'rok-2nd-marine-brigade', country: 'KR', labelKey: 'unitRokMarines',
    events: [
      {eventId: 'e-kr-combat', sourceIds: ['op-dragon-defense-statistics', 'kr-aks-deployment'], noteKey: 'unitCamRanhArrival'},
      {eventId: 'e-van-buren-tuy-hoa', sourceIds: ['press-cmh-buying-time'], noteKey: 'unitVanBuren'},
      {eventId: 'e-rok-marines-quang-ngai', sourceIds: ['unit-cmh-northern-provinces', 'unit-quang-ngai-provincial-report'], noteKey: 'unitQuangNgai'},
      {eventId: 'e-operation-dragon-eye', sourceIds: ['op-dragon-defense-statistics', 'op-dragon-iii-maf'], noteKey: 'unitDragonEye'},
      {eventId: 'e-kr-marines-withdraw', sourceIds: ['op-dragon-defense-statistics', 'kr-aks-deployment'], noteKey: 'unitMarineWithdrawal'},
    ],
    transfers: [
      {fromEventId: 'e-van-buren-tuy-hoa', toEventId: 'e-rok-marines-quang-ngai', sourceIds: ['unit-cmh-northern-provinces', 'unit-quang-ngai-provincial-report'], noteKey: 'unitTransferTuyQuang'},
    ],
  },
  {
    id: 'rok-capital-division', country: 'KR', labelKey: 'unitRokCapital',
    events: [
      {eventId: 'e-kr-capital-quy-nhon', sourceIds: ['op-dragon-defense-statistics', 'kr-aks-deployment'], noteKey: 'unitCapitalArrival'},
      {eventId: 'e-maengho-five', sourceIds: ['op-aks-maengho', 'op-korean-newsreel-565'], noteKey: 'unitMaengho'},
      {eventId: 'e-kr-26th-quy-nhon', sourceIds: ['op-dragon-defense-statistics', 'kr-aks-deployment'], noteKey: 'unit26Arrival'},
      {eventId: 'e-oh-jac-kyo', sourceIds: ['press-shim-operations'], noteKey: 'unitOhJacJoint'},
      {eventId: 'e-hong-kil-dong', sourceIds: ['press-shim-operations', 'press-cmh-allied-participation'], noteKey: 'unitHongJoint'},
    ],
  },
  {
    id: 'rok-9th-infantry-division', country: 'KR', labelKey: 'unitRokWhiteHorse',
    events: [
      {eventId: 'e-kr-white-horse-ninh-hoa', sourceIds: ['kr-aks-deployment', 'press-cmh-allied-participation'], noteKey: 'unitNinhHoa'},
      {eventId: 'e-oh-jac-kyo', sourceIds: ['press-shim-operations'], noteKey: 'unitOhJacJoint'},
      {eventId: 'e-hong-kil-dong', sourceIds: ['press-shim-operations', 'press-cmh-allied-participation'], noteKey: 'unitHongJoint'},
      {eventId: 'e-kr-baek-ma-nine', sourceIds: ['op-dragon-defense-statistics', 'press-cmh-allied-participation'], noteKey: 'unitBaekMa9'},
      {eventId: 'e-kr-dong-bo-seven', sourceIds: ['op-dragon-defense-statistics', 'press-cmh-allied-participation'], noteKey: 'unitDongBo7'},
      {eventId: 'e-kr-return', sourceIds: ['c-nak-return'], noteKey: 'unitWhiteHorseReturn'},
    ],
  },
  {
    id: 'us-1st-cavalry-division', country: 'US', labelKey: 'unitUsCavalry',
    events: [
      {eventId: 'e-quy-nhon-arrival-photo', sourceIds: ['unit-nara-quy-nhon', 'unit-tpt-plummer'], noteKey: 'unitQuyNhon'},
      {eventId: 'e-an-khe-arrival', sourceIds: ['unit-cmh-airmobility', 'unit-nara-quy-nhon'], noteKey: 'unitAnKhe'},
      {eventId: 'e-iadrang', sourceIds: ['unit-dpaa-ia-drang', 'unit-gia-lai-ia-drang'], noteKey: 'unitIaDrang'},
    ],
    transfers: [
      {fromEventId: 'e-quy-nhon-arrival-photo', toEventId: 'e-an-khe-arrival', sourceIds: ['unit-nara-quy-nhon', 'unit-cmh-airmobility'], noteKey: 'unitTransferQuyAn'},
    ],
  },
  {
    id: 'us-9th-marine-expeditionary-brigade', country: 'US', labelKey: 'unitUsMarines',
    events: [
      {eventId: 'e-danang', sourceIds: ['unit-usmc-chronology', 'c-nara-middle'], noteKey: 'unitDaNang'},
    ],
  },
];
