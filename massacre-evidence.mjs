// Historical place names follow the event sources. A locality can belong to several incidents.
const places = new Map();
const memberships = new Map();
function place(id, ko, vi, en = vi) {
  const entry = { id, label: { ko, vi, en } };
  places.set(id, entry);
  return id;
}
function sites(event, ...ids) {
  memberships.set('e-' + event, ids);
}
sites('phong', place('phong-nhi', '퐁니', 'Phong Nhị'), place('phong-nhat', '퐁넛', 'Phong Nhất'));
sites('ha', place('ha-my', '하미', 'Hà My'));
sites('mylai', place('son-my', '선미 (미라이 일대)', 'Sơn Mỹ (khu vực Mỹ Lai)', 'Sơn Mỹ (Mỹ Lai area)'));
sites('khanh-lam', place('khanh-lam', '카인럼 (쑤바 들판)', 'Khánh Lâm (cánh đồng Xứ Bá)', 'Khánh Lâm (Xứ Bá field)'));
sites('binh-hoa', place('tri-hoa', '찌호아', 'Tri Hòa'), place('long-binh', '롱빈', 'Long Bình'), place('an-phuoc', '안프억', 'An Phước'), place('cau-binh-hoa', '꺼우 (빈호아)', 'Xóm Cầu (Bình Hòa)', 'Cầu hamlet (Bình Hòa)'));
sites('phuoc-binh', place('phuoc-binh', '프억빈 (후대 프억록)', 'Phước Bình (sau là Phước Lộc)', 'Phước Bình (later Phước Lộc)'));
sites('dien-nien', place('dien-nien', '지엔니엔', 'Diên Niên'));
const binhAn = place('binh-an-binh-dinh', '옛 빈안사 (빈딘)', 'Xã Bình An cũ (Bình Định)', 'Former Bình An commune (Bình Định)');
sites('binh-an-go-dai', binhAn, place('go-dai', '고자이', 'Gò Dài'));
sites('binh-an-series', binhAn, 'go-dai');
sites('thanh-phong', place('thanh-phong', '타인퐁 (벤째)', 'Thạnh Phong (Bến Tre)'));
sites('son-thang', place('son-thang', '선탕 4', 'Sơn Thắng (4)'));
sites('vung-tau-phu-yen', place('vung-tau-phu-yen', '붕따우 마을 (푸옌)', 'Xóm Vũng Tàu (Phú Yên)', 'Vũng Tàu hamlet (Phú Yên)'));
sites('tho-lam', place('tho-lam', '토럼', 'Thọ Lâm'));
sites('chap-le', place('chap-le', '쩝레', 'Chấp Lễ'));
sites('nho-lam', place('nho-lam', '뇨럼', 'Nho Lâm'));
sites('thuy-bo', place('thuy-bo', '투이보 (후대 쩌우투이)', 'Thủy Bồ (sau là Châu Thủy)', 'Thủy Bồ (later Châu Thủy)'));
sites('kim-tai', place('kim-tai', '낌따이', 'Kim Tài'));
sites('tinh-tho', place('tho-tay', '토떠이 (버짜이)', 'Thọ Tây (Bờ Trãy)'), place('tho-nam', '토남 (녓 씨 정원)', 'Thọ Nam (vườn bà Nhất)', 'Thọ Nam (bà Nhất’s garden)'));
sites('ganh-da-vung-bau', place('phuoc-dong', '프억동 (가인다·붕바우)', 'Phước Đồng (Gành Đá–Vũng Bầu)'));
sites('ha-quang', place('ha-quang', '하꽝', 'Hà Quảng'));
sites('cam-an', place('cam-an', '껌안 (호이안)', 'Cẩm An (Hội An)'));
sites('tran-thi-to-house', place('go-noi', '고노이 (디엔퐁)', 'Gò Nổi (Điện Phong)'));
sites('duy-trinh', place('my-an-duy-trinh', '미안 (주이찐)', 'Mỹ An (Duy Trinh)'), place('vinh-an-duy-trinh', '빈안 (주이찐)', 'Vĩnh An (Duy Trinh)'));
const sonVien = place('son-vien', '선비엔 (주이응이어)', 'Sơn Viên (Duy Nghĩa)');
sites('duy-nghia-hanh', sonVien);
sites('duy-nghia-linh', sonVien);
sites('tay-son-tay-lieu', place('tay-son-tay', '떠이선떠이 (주이하이)', 'Tây Sơn Tây (Duy Hải)'));
sites('duy-nghia-nho', place('duy-nghia-nho', '주이응이어 (뇨 씨 방공호)', 'Duy Nghĩa (hầm ông Nho)', 'Duy Nghĩa (Nho’s shelter)'));
sites('duy-hai-dang-so', place('thuan-tri', '투언찌 (주이하이)', 'Thuận Trì (Duy Hải)'));
sites('binh-duong-dang-tra', place('binh-duong-5', '빈즈엉 5촌', 'Thôn 5 (Bình Dương)', 'Hamlet 5 (Bình Dương)'));
sites('binh-duong-nguyen-thep', place('binh-duong-6', '빈즈엉 6촌', 'Thôn 6 (Bình Dương)', 'Hamlet 6 (Bình Dương)'));
const binhDuong1 = place('binh-duong-1', '빈즈엉 1촌', 'Thôn 1 (Bình Dương)', 'Hamlet 1 (Bình Dương)');
sites('binh-duong-nguyen-trai', binhDuong1);
sites('dong-hanh', place('dong-hanh', '동하인', 'Đồng Hạnh'));
sites('la-tho', place('la-tho-nam', '라토남', 'La Thọ Nam'));
sites('van-quat', place('van-quat', '반꾸엇', 'Văn Quật'));
sites('trang-tram', place('lac-cau', '락꺼우 (짱쩜)', 'Lạc Câu (Trảng Trầm)'));
sites('duy-son-tra-chau', place('tra-chau', '짜쩌우 (주이선)', 'Trà Châu (Duy Sơn)'));
sites('tran-ke-dien-ban', place('dien-ban-area', '디엔반 일대 (마을 미확인)', 'Vùng Điện Bàn (chưa xác định thôn)', 'Điện Bàn area (village unconfirmed)'));
sites('my-long', place('my-long', '미롱', 'Mỹ Long'));
sites('dam-ba-o', place('binh-an-quang-ngai', '빈안 (꽝응아이 년호아1촌)', 'Bình An (Nhơn Hòa 1, Quảng Ngãi)'));
sites('ha-tay', place('ha-tay', '하떠이', 'Hà Tây'));
sites('ganh-ca', place('ganh-ca', '가인까 해변', 'Bờ biển Gành Cả', 'Gành Cả beach'));
sites('hoi-son', place('hoi-son', '호이선', 'Hội Sơn'));
sites('diem-hoi', place('diem-hoi', '지엠호이', 'Diêm Hội'));
sites('phu-thuong', place('phu-thuong', '푸트엉', 'Phú Thường'));
sites('vuon-kien', place('quang-hau', '꽝허우 (브언끼엔)', 'Quảng Hậu (Vườn Kiến)'));
sites('truong-thanh', place('truong-thanh', '쯔엉탄', 'Trường Thạnh'));
sites('hung-tri', place('hung-tri', '흥찌', 'Hưng Trị'));
sites('tan-giang', place('tan-giang', '떤지앙', 'Tân Giảng'));
sites('go-mai-hoa-my', place('van-loc', '반록 (고마이)', 'Vạn Lộc (Gò Mai)'));
sites('hoa-tay', place('binh-nam', '빈남 (호아떠이)', 'Bình Nam (Hòa Tây)'));

export function incidentLocalities(event) {
  const ids = memberships.get(typeof event === 'string' ? event : event?.id) || [];
  return ids.map(id => places.get(id));
}

// These roles refer to the subjects of the profiles, not necessarily to the person
// speaking in the account. An infant's family history is not eyewitness testimony.
const personRoles = new Map();
function peopleIn(role, ids, prefix = 'p-') {
  for (const id of ids.trim().split(/\s+/)) personRoles.set(prefix + id, role);
}
peopleIn('victim', `
157941108 157941113 157941114 157941116 157941117 157941121 157941124 157941127 157941129
157941131 157941132 157941133 157941134 157941135 157941136 157941147 157941154 157941155
157941156 157941158 157941164 157941177 157941184 157941186 157941187 157941198 157941208
157941220 157941224 157941246 157941249 157941258 157941260 157941265 157941269`, 'p-kv-');
peopleIn('survivor', `
157941109 157941118 157941122 157941125 157941142 157941143 157941150 157941161 157941163 157941175
157941182 157941188 157941245 157941256 157941257 157941259 172568579`, 'p-kv-');
peopleIn('relative', `
157941112 157941119 157941120 157941123 157941126 157941130 157941138 157941139
157941140 157941144 157941145 157941146 157941148 157941149 157941157 157941159
157941165 157941168 157941170 157941171 157941172 157941173 157941174 157941176
157941178 157941179 157941180 157941181 157941183 157941185 157941189 157941190
157941191 157941193 157941194 157941195 157941196 157941197 157941199 157941205
157941209 157941210 157941211 157941212 157941214 157941215 157941216 157941217
157941218 157941219 157941221 157941222 157941223 157941225 157941226 157941227
157941228 157941229 157941230 157941231 157941232 157941233 157941234 157941235
157941236 157941237 157941238 157941239 157941240 157941241 157941242 157941243
157941244 157941247 157941250 157941251 157941252 157941253 157941255 157941261
157941262 157941263 157941264 157941267 157941268 157941270 170858462 172319185
172440927 172602097`, 'p-kv-');
peopleIn('witness', '157941128 157941151 157941152 157941153 157941254', 'p-kv-');
peopleIn('survivor', `thanh-phong nguyen-duc-sang thanh-ha truong-thi-hu-ha-my ha-my-hoa
ha-my-dinh ha-my-bon ha-my-bong ha-my-thu ha-my-loi ha-my-kha ha-my-mai ha-my-hong do-ba
tran-van-duc-sonmy tran-thi-ha-sonmy le-thi-sot tran-van-chau-nho-lam nguyen-quoc-tuan-thuy-bo
truong-thanh-kinh hung-tri-huan hung-tri-nhan`);
peopleIn('relative', `tran-thi-ba-ha-my ha-my-lap ha-my-nho ha-my-tin ha-my-ha ha-my-tam
ha-my-ba doan-tan-phu vuon-kien-thuong hung-tri-bich`);
peopleIn('victim', 'le-thi-thoai-ha-my tran-kien-chap-le nguyen-thi-toi-thuy-bo');
peopleIn('witness', 'thompson larry-colburn glenn-andreotta truong-thi-kha-thuy-bo');
peopleIn('researcher', 'kwon');
peopleIn('recorder', 'ron-haeberle koh j-vaughn ronald-ridenhour seymour-hersh truong-khoi-thanhphong');
peopleIn('survivor', 'bui-thi-luom');
peopleIn('relative', 'nguyen-thi-hang-thanhphong');
peopleIn('context', 'thich-tu-hieu');

// Only the cited account supplies this attribution. Province-wide inventories and
// nearby operations are never used to assign a unit to a particular incident.
const forceCitations = {
  'binh-hoa':'v-binh-hoa-tuoitre', 'dien-nien':'v-dien-phuoc-government',
  'binh-an-go-dai':'v-binh-an-gialai', 'vung-tau-phu-yen':'v-vung-tau-tho-lam-memorial',
  'tho-lam':'v-vung-tau-tho-lam-yeongnam', 'nho-lam':'op-nholam-sggp',
  'kim-tai':'arc-gialai-kimtai', 'tinh-tho':'kv-157941413', 
  'ha-quang':'kv-157941397','cam-an':'kv-157941389','tran-thi-to-house':'kv-157941415',
  'duy-trinh':'qn-duy-trinh-tuoitre','duy-nghia-hanh':'kv-157941384','tay-son-tay-lieu':'kv-157941406',
  'duy-nghia-nho':'kv-157941398','duy-hai-dang-so':'kv-157941399','duy-nghia-linh':'kv-157941383',
  'binh-duong-dang-tra':'kv-157941448','binh-duong-nguyen-thep':'kv-157941439','binh-duong-nguyen-trai':'kv-157941438',
  'dong-hanh':'kv-157941264','la-tho':'kv-157941178','van-quat':'kv-157941118','trang-tram':'kv-157941254',
  'duy-son-tra-chau':'kv-157941381','my-long':'kv-157941199','dam-ba-o':'kv-157941442',
  'ha-tay':'kv-157941128','ganh-ca':'kv-157941437','hoi-son':'kv-157941416','diem-hoi':'kv-157941416',
  'phu-thuong':'kv-157941416','vuon-kien':'kv-157941449','hung-tri':'mem-hung-tri',
  'tan-giang':'kv-157941407','go-mai-hoa-my':'kv-157941418','hoa-tay':'kv-157941440',
};

const wording = (ko, vi, en) => ({ko,vi,en});
const koreanForces = wording('한국군', 'Quân Hàn Quốc', 'South Korean troops');
const blueDragon = wording('한국 해병대 청룡여단', 'Lữ đoàn Rồng Xanh, Thủy quân lục chiến Hàn Quốc', 'South Korean Marine Blue Dragon Brigade');
const unitClaims = {
  phong: [['s-judgment', wording('한국 해병 제2여단 제1대대 제1중대','Đại đội 1, Tiểu đoàn 1, Lữ đoàn 2 Thủy quân lục chiến Hàn Quốc','1st Company, 1st Battalion, 2nd Brigade, Republic of Korea Marine Corps'),
    wording('서울중앙지법 항소심이 퐁니 주민을 향한 총격의 주체로 판단한 중대다.','Bản án phúc thẩm của Tòa án quận Trung tâm Seoul xác định đại đội này đã bắn vào dân thường ở Phong Nhị.','The Seoul Central District Court’s appellate judgment identified this company in the shooting of Phong Nhị residents.')]],
  ha: [['ha-my-nhandan-2013', blueDragon]],
  mylai: [['s-my-lai', wording('미 육군 제20보병연대 제1대대 C중대','Đại đội C, Tiểu đoàn 1, Trung đoàn Bộ binh 20, Lục quân Hoa Kỳ','Charlie Company, 1st Battalion, 20th Infantry, U.S. Army'),
    wording('미군이 미라이 4로 표기한 마을의 기록이다.','Đơn vị này được ghi nhận tại địa điểm mà quân Mỹ gọi là Mỹ Lai (4).','This identifies the unit at the settlement U.S. records called Mỹ Lai (4).')]],
  'binh-an-series': [['role-binh-an-heritage',wording('한국 육군 수도사단 (맹호부대) 일부 병력','Một bộ phận Sư đoàn Mãnh Hổ của Hàn Quốc','Elements of the South Korean Capital (Tiger) Division'),wording('빈딘성 문화체육기관의 2024년 추모시설 보수 연설은 이 사단을 옛 빈안사의 여러 사건에 걸쳐 언급한다.','Bài phát biểu của cơ quan văn hóa Bình Định năm 2024 nêu sư đoàn này khi nói về chuỗi vụ việc tại xã Bình An cũ.','A 2024 address by Bình Định’s cultural authority names the division in its account of the series across the former Bình An commune.')]],
  'khanh-lam': [['v-khanh-lam-ptq', blueDragon, wording('꽝응아이 방송이 당시 지역에 주둔한 부대로 언급한다.','Đài Quảng Ngãi nêu lữ đoàn này trong bối cảnh đóng quân tại khu vực.','Quảng Ngãi television identifies the brigade in its account of the regional occupation.')]],
  'phuoc-binh': [['v-dien-phuoc-government',wording('한국 해병대 청룡여단 제3대대 소속 소대','Một trung đội thuộc Tiểu đoàn 3, Lữ đoàn Rồng Xanh Hàn Quốc','A platoon of the 3rd Battalion, South Korean Blue Dragon Brigade'),
    wording('꽝응아이성은 프억빈 학교에서 벌어진 사건에 이 소대를 명시한다.','Tỉnh Quảng Ngãi nêu trung đội này trong phần nói về sân trường Phước Bình.','Quảng Ngãi province names the platoon in its account of the schoolyard at Phước Bình.')]],
  'chap-le': [['arc-vo-danh-chap-le',wording('보자인이 지목한 한국군 맹호부대','Đơn vị Mãnh Hổ của Hàn Quốc theo hồi ức Võ Danh','South Korean Tiger unit named in Võ Danh’s account')]],
  'truong-thanh': [['mem-truong-thanh',wording('한국 육군 수도사단 (맹호부대)','Sư đoàn Thủ đô (Mãnh Hổ) của Hàn Quốc','South Korean Army Capital (Tiger) Division')]],
  'son-thang': [['v-son-thang-marine-law',wording('미 해병대 순찰대','Đội tuần tra Thủy quân lục chiến Hoa Kỳ','U.S. Marine patrol')]],
  'thanh-phong': [['v-thanh-phong-interviews',wording('밥 케리가 지휘한 미 해군 특수전 부대원들','Các thành viên đội SEAL Hải quân Hoa Kỳ do Bob Kerrey chỉ huy','U.S. Navy SEAL patrol commanded by Bob Kerrey'),
    wording('방송 인터뷰에서 케리와 클랜은 민간인 사망에 이른 경위를 서로 다르게 설명했다.','Trong các cuộc phỏng vấn, Kerrey và Klann kể khác nhau về hoàn cảnh thường dân bị giết.','In the broadcast interviews Kerrey and Klann gave different accounts of how civilians were killed.')]],
  'thuy-bo': [
    ['arc-thuybo-ued', koreanForces], ['arc-thuybo-danang', koreanForces],
    ['arc-thuybo-tienphong', wording('띠엔퐁이 지목한 미군','Quân Mỹ theo báo Tiền Phong','U.S. troops in Tiền Phong’s account')],
    ['arc-thuybo-usmc-history',wording('미 해병 제1연대 제2대대 H중대 (교전 기록)','Đại đội H, Tiểu đoàn 2, Trung đoàn 1 Thủy quân lục chiến Mỹ (ghi chép giao tranh)','Company H, 2nd Battalion, 1st Marines (combat account)')],
  ],
};

// Curated exceptions include later records whose catalog entry is attached to a
// publication or exhibition event, and people who recorded the aftermath.
const additionalMaterials = {
  'e-mylai': ['mem-poster-saam','arc-mylai-folkways','lit-lake-woods'],
};
const extraPeople = {
  'e-phong': {
    'p-j-vaughn':['press-tuoitre-phong-exhibition','s-judgment'],
    'p-koh':['press-tuoitre-phong-exhibition','b-koh-1968-revised'],
  },
  'e-khanh-lam': {'p-koh':['v-khanh-lam-hani']},
  'e-mylai': {
    'p-ron-haeberle':['mem-haeberle','lit-sonmy-interview'],
    'p-ronald-ridenhour':['lit-ridenhour-letter','lit-ridenhour-recollection'],
    'p-seymour-hersh':['role-hersh-recollection','role-hersh-interview'],
    'p-kwon':['s-kwon'],
  },
  'e-thanh-phong': {'p-truong-khoi-thanhphong':['role-thanhphong-znews'],'p-bui-thi-luom':['role-thanhphong-znews','role-thanhphong-latimes'],'p-nguyen-thi-hang-thanhphong':['role-thanhphong-znews'],'p-bob-kerrey':['v-thanh-phong-interviews'],'p-gerhard-klann':['v-thanh-phong-interviews']},
};
const specialMaterials = {
  'c-loc-peers':'investigation','arc-peers-vol1':'investigation','lit-ridenhour-letter':'investigation',
  'b-kwon-ghosts':'scholarship','b-koh-1968-revised':'reporting','s-tribunal':'investigation',
  'v-son-thang-marine-law':'investigation','arc-sonmy-1993':'context','arc-vhp-obrien':'context',
  'v-vung-tau-tho-lam-memorial':'memorial','v-binh-an-decision':'memorial',
  'arc-thuybo-danang':'memorial','op-binhdinh-heritage-2024':'memorial',
};
const genreRoles = {
  news:'reporting', academic:'scholarship', legal:'investigation', testimony:'testimony',
  photography:'photograph', novel:'literature', poetry:'literature','short-fiction':'literature',
  'opera-recording':'artwork','art-catalog':'artwork','film-catalog':'artwork',
};
function materialRole(source) {
  if (specialMaterials[source.id]) return specialMaterials[source.id];
  if (source.id.startsWith('kv-')) {
    const collection = new URL(source.url).pathname.split('/')[1];
    if (collection === 'cenotaph') return 'memorial';
    if (collection === 'victims') return 'register';
  }
  return genreRoles[source.genre] || 'context';
}

const recordingNotes = {
  'p-koh': {
    'e-phong':wording('전쟁 후 본이 찍은 사진을 단서로 마을을 방문해 주민의 증언을 수집했다.','Sau chiến tranh, ông lần theo các bức ảnh của Vaughn, đến hai thôn và thu thập lời kể của dân làng.','After the war he used Vaughn’s photographs to find villagers and collect their accounts.'),
    'e-khanh-lam':wording('전후 위령비 보수와 추모식 소식을 보도했다.','Ông đưa tin sau chiến tranh về việc sửa bia và lễ tưởng niệm.','He reported on the postwar restoration of the memorial and the commemoration.'),
  },
};
const genericForceNote = wording('이 자료가 지목한 군대다. 세부 부대는 이 연결에서 특정되지 않는다.','Tư liệu này xác định lực lượng ở cấp quốc gia. Chưa xác định đơn vị cụ thể hơn trong liên kết này.','This source identifies the national force. A more specific unit has yet to be established for this link.');

export function incidentEvidence(data, event) {
  if (!incidentLocalities(event).length) return [];
  const lang = data.meta?.language || 'ko';
  const sources = new Map(data.sources.map(source => [source.id,source]));
  const people = new Map(data.people.map(person => [person.id,person]));
  const materialIds = new Set([...event.sourceIds, ...data.sources.filter(s => s.relatedEventIds?.includes(event.id)).map(s => s.id),
    ...(additionalMaterials[event.id] || [])]);
  const edges = [];
  const id = event.id.slice(2);
  for (const [sourceId, name, note] of unitClaims[id] || []) {
    const src = sources.get(sourceId);
    if (src) edges.push({role:'force',label:name[lang],note:note?.[lang] || src.note,sourceIds:[sourceId]});
  }
  if (!unitClaims[id] && forceCitations[id]) {
    edges.push({role:'force',label:koreanForces[lang],note:genericForceNote[lang],sourceIds:[forceCitations[id]]});
  }
  const relatedPeople = extraPeople[event.id] || {};
  for (const pid of new Set([...event.people,...Object.keys(relatedPeople)])) {
    const person = people.get(pid);
    if (!person) continue;
    const sourceIds = (relatedPeople[pid] || person.sourceIds.filter(sourceId => materialIds.has(sourceId))).filter(sid => sources.has(sid));
    if (!sourceIds.length) continue;
    edges.push({role:personRoles.get(pid) || 'participant',personId:pid,
      note:recordingNotes[pid]?.[event.id]?.[lang] || person.role,sourceIds});
  }
  for (const sid of materialIds) {
    const source = sources.get(sid);
    if (!source) continue;
    const role = materialRole(source);
    edges.push({role, materialId:sid, note:source.note, sourceIds:[sid]});
  }
  if (event.id === 'e-phong') edges.push({
    role:'photograph', label:wording('J. 본의 피해 현장 사진','Ảnh của J. Vaughn ghi lại hậu quả vụ thảm sát','J. Vaughn’s photographs of the aftermath')[lang],
    note:wording('항소심 판결문은 사진을 증거로 다룬다. 뚜오이쩨는 전후 서울 전시에서 사진들이 어떻게 사용되었는지 기록했다.','Bản án phúc thẩm xem xét các bức ảnh trong phần chứng cứ. Tuổi Trẻ ghi nhận cách chúng được sử dụng trong triển lãm sau chiến tranh ở Seoul.','The appellate judgment discusses the photographs as evidence. Tuổi Trẻ reports how the images were used in a postwar exhibition in Seoul.')[lang],
    sourceIds:['s-judgment','press-tuoitre-phong-exhibition'],
  });
  if (event.id === 'e-thanh-phong') edges.push({
    role:'photograph',label:wording('쯔엉커이가 촬영한 부이티르엄의 2016년 초상','Chân dung Bùi Thị Lượm năm 2016 do Trương Khởi chụp','Trương Khởi’s 2016 portrait of Bùi Thị Lượm')[lang],
    note:sources.get('role-thanhphong-znews')?.note, sourceIds:['role-thanhphong-znews'],
  });
  return edges;
}
