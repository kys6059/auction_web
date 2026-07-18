// Global State
let currentPage = 1;
let currentLimit = 15;
let totalCases = 0;
let apiBaseUrl = window.location.protocol === 'file:' ? 'http://localhost:8000' : ''; // 접속 프로토콜에 맞춰 동적 할당
let selectedCourt = null;
let selectedCaseNo = null;
let selectedItemNo = null;
let currentCaseDetail = null;

// DOM Elements - Navigation
const tabSearch = document.getElementById('tab-search');
const tabMypage = document.getElementById('tab-mypage');
const paneSearchContainer = document.getElementById('pane-search-container');
const paneMypageContainer = document.getElementById('pane-mypage-container');

// DOM Elements - Splitter
const filterBox = document.getElementById('filter-box');
const splitter = document.getElementById('splitter');

// DOM Elements - Filters
const selectCourt = document.getElementById('filter-court');
const selectItemType = document.getElementById('filter-item-type');
const selectSido = document.getElementById('filter-sido');
const inputSearch = document.getElementById('filter-search');
const inputStartDate = document.getElementById('filter-start-date');
const inputEndDate = document.getElementById('filter-end-date');
const selectEviction = document.getElementById('filter-eviction');
const rangeProfit = document.getElementById('filter-profit');
const labelProfit = document.getElementById('label-profit');
const btnReset = document.getElementById('btn-reset');
const btnApply = document.getElementById('btn-apply');
const btnSaveSearch = document.getElementById('btn-save-search');

// DOM Elements - List & Pagination
const cardsGrid = document.getElementById('cards-grid');
const labelTotalCount = document.getElementById('total-count');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const labelCurrentPage = document.getElementById('current-page');
const selectLimit = document.getElementById('select-limit');

// DOM Elements - Detail Panel (BM Replica)
const detailEmpty = document.getElementById('detail-empty');
const detailLoader = document.getElementById('detail-loader');
const detailWrapper = document.getElementById('detail-wrapper');
const btnToggleFavorite = document.getElementById('btn-toggle-favorite');
const favoriteStar = document.getElementById('favorite-star');
const favoriteText = document.getElementById('favorite-text');

// DOM Elements - My Page Items
const mypageSearches = document.getElementById('mypage-searches');
const mypageFavorites = document.getElementById('mypage-favorites');
const mypageRecents = document.getElementById('mypage-recents');

// --- Helper Functions ---
function formatMoney(value) {
    if (!value || isNaN(value)) return '0원';
    value = parseInt(value);
    
    if (value >= 100000000) {
        const eok = Math.floor(value / 100000000);
        const rest = Math.round((value % 100000000) / 10000);
        if (rest > 0) {
            return `${eok}억 ${rest.toLocaleString()}만원`;
        }
        return `${eok}억원`;
    } else {
        const man = Math.round(value / 10000);
        return `${man.toLocaleString()}만원`;
    }
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    return dateStr.replace(/(\d{4})[-.](\d{2})[-.](\d{2})/, '$1-$2-$3');
}

function getEvictionDifficultyText(difficulty) {
    const texts = {
        1: '🟢 쉬움 (공실/인도)',
        2: '🔵 보통 (소멸임차)',
        3: '🟡 주의 (대항력유)',
        4: '🔴 경고 (인수금유)'
    };
    return texts[difficulty] || texts[2];
}

function getEvictionDifficultyBadge(difficulty) {
    const badges = {
        1: '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-600 border border-emerald-200">🟢 쉬움 (공실/인도)</span>',
        2: '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-600 border border-blue-200">🔵 보통 (소멸임차)</span>',
        3: '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">🟡 주의 (대항력유)</span>',
        4: '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-600 border border-rose-200">🔴 경고 (인수보증금)</span>'
    };
    return badges[difficulty] || badges[2];
}

function getTenantStatusBadge(status) {
    const badges = {
        '안전': '<span class="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs px-2.5 py-1 rounded-md font-bold">🟢 안전 (인수금 없음)</span>',
        '인수보증금있음': '<span class="bg-rose-50 text-rose-600 border border-rose-200 text-xs px-2.5 py-1 rounded-md font-bold">🔴 인수보증금 있음</span>',
        '대항력미상': '<span class="bg-amber-50 text-amber-700 border border-amber-200 text-xs px-2.5 py-1 rounded-md font-bold">🟡 대항력 미상</span>'
    };
    return badges[status] || '<span class="bg-slate-100 text-slate-500 text-xs px-2.5 py-1 rounded-md border border-slate-200">미분석</span>';
}

// --- App Initialization ---
async function init() {
    registerNavigationEvents();
    registerSplitterEvents();
    registerAccordionEvents();
    registerFilterEvents();
    registerFavoriteEvents();
    
    await loadFilters();
    loadCases();
    renderMypageLists();
}

// --- Event Registrations ---

// 1. Navigation Tabs
function registerNavigationEvents() {
    tabSearch.addEventListener('click', () => {
        tabSearch.className = "px-5 py-1.5 rounded-md text-xs font-bold bg-white text-brand-600 shadow-sm border border-slate-200/50 transition-all";
        tabMypage.className = "px-5 py-1.5 rounded-md text-xs font-bold text-slate-505 hover:text-slate-900 transition-all";
        paneSearchContainer.classList.remove('hidden');
        paneMypageContainer.classList.add('hidden');
    });

    tabMypage.addEventListener('click', () => {
        tabMypage.className = "px-5 py-1.5 rounded-md text-xs font-bold bg-white text-brand-600 shadow-sm border border-slate-200/50 transition-all";
        tabSearch.className = "px-5 py-1.5 rounded-md text-xs font-bold text-slate-505 hover:text-slate-900 transition-all";
        paneSearchContainer.classList.add('hidden');
        paneMypageContainer.classList.remove('hidden');
        renderMypageLists();
    });
}

// 2. Drag Splitter (Adjust height of filter box)
function registerSplitterEvents() {
    let isDragging = false;
    
    splitter.addEventListener('mousedown', (e) => {
        isDragging = true;
        splitter.classList.add('active');
        document.body.style.cursor = 'ns-resize';
        document.body.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        
        const mainRect = document.querySelector('main').getBoundingClientRect();
        const relativeY = e.clientY - mainRect.top;
        
        // Boundaries
        const minHeight = 180;
        const maxHeight = 550;
        
        let newHeight = relativeY;
        if (newHeight < minHeight) newHeight = minHeight;
        if (newHeight > maxHeight) newHeight = maxHeight;
        
        filterBox.style.height = `${newHeight}px`;
    });

    document.addEventListener('mouseup', () => {
        if (isDragging) {
            isDragging = false;
            splitter.classList.remove('active');
            document.body.style.cursor = 'default';
            document.body.style.userSelect = 'auto';
        }
    });
}

// 3. Accordions (Collapse & Expand)
function registerAccordionEvents() {
    document.querySelectorAll('.accordion-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const target = document.getElementById(targetId);
            const arrow = btn.querySelector('.arrow-icon');
            
            if (target.classList.contains('hidden')) {
                target.classList.remove('hidden');
                arrow.classList.add('rotate-180');
            } else {
                target.classList.add('hidden');
                arrow.classList.remove('rotate-180');
            }
        });
    });
}

// 4. Filters & Searching
function registerFilterEvents() {
    inputSearch.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            currentPage = 1;
            loadCases();
        }
    });

    selectCourt.addEventListener('change', () => { currentPage = 1; loadCases(); });
    selectItemType.addEventListener('change', () => { currentPage = 1; loadCases(); });
    selectSido.addEventListener('change', () => { currentPage = 1; loadCases(); });
    selectEviction.addEventListener('change', () => { currentPage = 1; loadCases(); });

    rangeProfit.addEventListener('input', (e) => {
        labelProfit.textContent = `${e.target.value}%`;
    });
    rangeProfit.addEventListener('change', () => {
        currentPage = 1;
        loadCases();
    });

    btnReset.addEventListener('click', () => {
        inputSearch.value = '';
        selectCourt.value = '';
        selectItemType.value = '';
        selectSido.value = '';
        inputStartDate.value = '';
        inputEndDate.value = '';
        selectEviction.value = '';
        rangeProfit.value = 0;
        labelProfit.textContent = '0%';
        currentPage = 1;
        loadCases();
    });

    btnPrev.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            loadCases();
        }
    });

    btnNext.addEventListener('click', () => {
        currentPage++;
        loadCases();
    });

    selectLimit.addEventListener('change', (e) => {
        currentLimit = parseInt(e.target.value);
        currentPage = 1;
        loadCases();
    });

    btnSaveSearch.addEventListener('click', () => {
        const queryLabel = inputSearch.value.trim() || `${selectCourt.value || '전체법원'} - ${selectItemType.value || '전체종류'}`;
        const queryObj = {
            search: inputSearch.value.trim(),
            court: selectCourt.value,
            item_type: selectItemType.value,
            sido: selectSido.value,
            start_date: inputStartDate.value,
            end_date: inputEndDate.value,
            eviction: selectEviction.value,
            profit: rangeProfit.value
        };
        
        let searches = JSON.parse(localStorage.getItem('saved_searches') || '[]');
        searches.push({ label: queryLabel, date: new Date().toLocaleDateString(), params: queryObj });
        localStorage.setItem('saved_searches', JSON.stringify(searches));
        alert('현재 검색 조건이 마이페이지에 저장되었습니다.');
        renderMypageLists();
    });
}

// --- Load Metadata Filter Options ---
async function loadFilters() {
    try {
        const response = await fetch(`${apiBaseUrl}/api/filters`);
        const data = await response.json();
        
        data.courts.forEach(court => {
            const opt = document.createElement('option');
            opt.value = court; opt.textContent = court;
            selectCourt.appendChild(opt);
        });
        data.item_types.forEach(type => {
            const opt = document.createElement('option');
            opt.value = type; opt.textContent = type;
            selectItemType.appendChild(opt);
        });
        data.sidos.forEach(sido => {
            const opt = document.createElement('option');
            opt.value = sido; opt.textContent = sido;
            selectSido.appendChild(opt);
        });
    } catch (e) {
        console.error("Error loading filters", e);
    }
}

// --- Load Cases to List (Left Pane) ---
async function loadCases() {
    cardsGrid.innerHTML = `
        <div class="flex justify-center items-center py-10">
            <div class="w-6 h-6 border-2 border-brand-500/20 border-t-brand-500 rounded-full animate-spin"></div>
        </div>
    `;
    
    try {
        const queryParams = new URLSearchParams({
            page: currentPage,
            limit: currentLimit
        });

        if (inputSearch.value.trim()) queryParams.append('search', inputSearch.value.trim());
        if (selectCourt.value) queryParams.append('court', selectCourt.value);
        if (selectItemType.value) queryParams.append('item_type', selectItemType.value);
        if (selectSido.value) queryParams.append('sido', selectSido.value);
        if (inputStartDate.value) queryParams.append('start_date', inputStartDate.value);
        if (inputEndDate.value) queryParams.append('end_date', inputEndDate.value);
        if (selectEviction.value) queryParams.append('eviction_difficulty', selectEviction.value);
        if (parseInt(rangeProfit.value) > 0) queryParams.append('min_profit_pct', rangeProfit.value);

        const response = await fetch(`${apiBaseUrl}/api/cases?${queryParams.toString()}`);
        const data = await response.json();
        
        totalCases = data.total_count;
        labelTotalCount.textContent = totalCases;
        labelCurrentPage.textContent = currentPage;
        cardsGrid.innerHTML = '';

        if (!data.cases || data.cases.length === 0) {
            cardsGrid.innerHTML = `<div class="text-sm text-slate-500 text-center py-10">조건에 일치하는 경매 사건이 없습니다.</div>`;
            btnPrev.disabled = true;
            btnNext.disabled = true;
            return;
        }

        renderListItems(data.cases);
        
        btnPrev.disabled = currentPage === 1;
        btnNext.disabled = !data.has_more;

    } catch (e) {
        cardsGrid.innerHTML = `<div class="text-sm text-rose-500 text-center py-10">목록을 로딩하지 못했습니다.</div>`;
        console.error("Error loading cases", e);
    }
}

// --- Render List Items in Left Pane ---
function renderListItems(cases) {
    cases.forEach(c => {
        const item = document.createElement('div');
        item.className = 'p-3.5 bg-slate-50/50 border border-slate-200 hover:border-brand-500/50 hover:bg-slate-50 rounded-xl cursor-pointer transition-all flex justify-between items-start gap-4';
        
        const safetyBadge = getTenantStatusBadge(c.tenant_status);
        const difficultyText = getEvictionDifficultyText(c.eviction_difficulty || 1);

        if (selectedCourt === c.court_name && selectedCaseNo === c.case_no && selectedItemNo === c.item_no) {
            item.classList.add('border-brand-500', 'bg-brand-50/20');
        }

        item.innerHTML = `
            <div class="space-y-2 flex-1 min-w-0">
                <div class="flex items-center space-x-2">
                    <span class="text-xs text-brand-700 font-bold bg-brand-50 px-2 py-0.5 rounded font-display border border-brand-100">${c.case_no} [${c.item_no}]</span>
                    <span class="text-xs text-slate-500 font-bold truncate">${c.court_name}</span>
                </div>
                <h4 class="text-sm font-bold text-slate-800 truncate">${c.apt_name || c.item_type || '경매 물건'}</h4>
                <div class="flex justify-between text-xs text-slate-500">
                    <span>최저가: <strong class="text-rose-600 font-bold">${formatMoney(c.min_bid_price)}</strong></span>
                    <span class="text-slate-400">감정: ${formatMoney(c.appraisal_value)}</span>
                </div>
            </div>
            <div class="flex flex-col items-end space-y-1.5 shrink-0 text-xs font-semibold">
                <span class="text-slate-500 font-bold">${c.uchal_count || '신건'}</span>
                <span class="text-slate-400">${difficultyText.split(' ')[0]}</span>
            </div>
        `;
        
        item.addEventListener('click', () => {
            document.querySelectorAll('#cards-grid > div').forEach(div => {
                div.classList.remove('border-brand-500', 'bg-brand-50/20');
            });
            item.classList.add('border-brand-500', 'bg-brand-50/20');
            
            selectedCourt = c.court_name;
            selectedCaseNo = c.case_no;
            selectedItemNo = c.item_no;
            loadCaseDetail(c.court_name, c.case_no, c.item_no);
        });
        
        cardsGrid.appendChild(item);
    });
}

// --- Load Case Detail (Right Pane) ---
async function loadCaseDetail(court, caseNo, itemNo) {
    detailEmpty.classList.add('hidden');
    detailWrapper.classList.add('hidden');
    detailLoader.classList.remove('hidden');
    
    try {
        const response = await fetch(`${apiBaseUrl}/api/cases/${encodeURIComponent(court)}/${encodeURIComponent(caseNo)}/${itemNo}`);
        const data = await response.json();
        
        currentCaseDetail = data;
        detailLoader.classList.add('hidden');
        detailWrapper.classList.remove('hidden');
        
        renderCaseDetail(data);
        addToRecentViews(data.basic);
    } catch (e) {
        detailLoader.classList.add('hidden');
        detailEmpty.classList.remove('hidden');
        console.error("Error loading case detail", e);
    }
}

// --- Render Case Detail (Competitor BM Replica) ---
function renderCaseDetail(data) {
    const b = data.basic;
    const h = data.history || [];
    const t = data.tenants || [];
    const spec = data.sale_spec;

    // Header values
    document.getElementById('bm-case-no').textContent = b.case_no;
    document.getElementById('bm-court').textContent = `*${b.court_name}`;
    document.getElementById('bm-date').textContent = `*매각기일: ${formatDate(b.auction_date)}`;
    document.getElementById('bm-department').textContent = `*${b.department || '경매계'}`;

    // Table values mapping
    document.getElementById('bm-address-full').textContent = b.address_full;
    document.getElementById('bm-address-road').textContent = b.address_full;
    document.getElementById('bm-appraisal').textContent = b.appraisal_value ? `${b.appraisal_value.toLocaleString()}원` : '-';
    document.getElementById('bm-min-price').textContent = b.min_bid_price ? `${b.min_bid_price.toLocaleString()}원` : '-';
    
    if (b.appraisal_value > 0) {
        const pct = Math.round((b.min_bid_price / b.appraisal_value) * 100);
        document.getElementById('bm-min-price-pct').textContent = `(${pct}% 최저가) ${b.uchal_count || '신건'}`;
    }

    document.getElementById('bm-item-type').textContent = `${b.item_type || '-'} [공급면적]`;
    document.getElementById('bm-deposit').textContent = b.bid_deposit ? `${b.bid_deposit.toLocaleString()}원` : '-';
    document.getElementById('bm-land-area').textContent = b.land_area || '-';
    document.getElementById('bm-building-area').textContent = b.building_area || '-';
    document.getElementById('bm-sale-type').textContent = b.list_type || '토지·건물 일괄매각';
    document.getElementById('bm-commencement-date').textContent = b.commencement_date || '-';
    document.getElementById('bm-claim-amount').textContent = b.claim_amount ? `${b.claim_amount.toLocaleString()}원` : '0원';
    document.getElementById('bm-case-name').textContent = b.item_note ? b.item_note.split('\n')[0] : '부동산경매';
    document.getElementById('bm-dividend-date').textContent = b.dividend_demand_date || '-';

    document.getElementById('bm-owner').textContent = b.owner || '미상';
    document.getElementById('bm-debtor').textContent = b.debtor || '미상';
    document.getElementById('bm-creditor').textContent = b.creditor || '미상';

    // 1. Minimized History Sub-table
    const historyTbody = document.getElementById('bm-history-tbody');
    historyTbody.innerHTML = '';
    if (h.length === 0) {
        historyTbody.innerHTML = `<tr><td colspan="4" class="p-3 text-center text-slate-500">기일 내역 없음</td></tr>`;
    } else {
        h.forEach((item, idx) => {
            const tr = document.createElement('tr');
            tr.className = 'border-b border-slate-200 hover:bg-slate-100/50';
            tr.innerHTML = `
                <td class="p-2">${idx + 1}차</td>
                <td class="p-2">${formatDate(item.auction_date)}</td>
                <td class="p-2 font-semibold text-slate-700">${formatMoney(item.min_bid_price)}</td>
                <td class="p-2 font-bold text-slate-600">${item.result_status || '진행'}</td>
            `;
            historyTbody.appendChild(tr);
        });
    }

    // 2. Images Gallery & Toggle Section
    const imagesGrid = document.getElementById('bm-images-grid');
    const expandedGallery = document.getElementById('bm-gallery-expanded');
    const btnToggleGallery = document.getElementById('btn-toggle-gallery');
    
    imagesGrid.innerHTML = '';
    expandedGallery.innerHTML = '';
    expandedGallery.classList.add('hidden');
    btnToggleGallery.querySelector('span').textContent = '사진 펼쳐보기';
    btnToggleGallery.querySelector('svg').classList.remove('rotate-180');

    let year = '';
    const yearMatch = b.case_no.match(/^(\d{4})/);
    if (yearMatch) year = yearMatch[1];
    
    // Draw 4 preview images (grid-cols-4 layout, smaller sizes h-20)
    for (let i = 1; i <= 4; i++) {
        const img = document.createElement('img');
        const filename = i === 1 ? `${b.case_no}_${b.item_no || 1}.jpg` : `${b.case_no}_${b.item_no || 1}_${i}.jpg`;
        img.src = `${apiBaseUrl}/images/${encodeURIComponent(b.court_name)}/${year}/${encodeURIComponent(filename)}`;
        img.alt = '경매 사진';
        img.className = 'h-20 w-full object-cover rounded-lg border border-slate-200 bg-slate-100 shadow-sm';
        img.onerror = function() {
            this.src = 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?ixlib=rb-4.0.3&auto=format&fit=crop&w=300&q=80';
        };
        imagesGrid.appendChild(img);
    }

    // Load full photos starting from 5th photo to avoid duplication (i = 5 to i = 12)
    for (let i = 5; i <= 12; i++) {
        const img = document.createElement('img');
        const filename = `${b.case_no}_${b.item_no || 1}_${i}.jpg`;
        img.src = `${apiBaseUrl}/images/${encodeURIComponent(b.court_name)}/${year}/${encodeURIComponent(filename)}`;
        img.alt = '상세 사진';
        img.className = 'w-full h-20 object-cover rounded-lg border border-slate-200 bg-slate-100 shadow-sm';
        img.onerror = function() { this.style.display = 'none'; }; // hide if missing
        expandedGallery.appendChild(img);
    }

    // Toggle button handler
    btnToggleGallery.onclick = function() {
        if (expandedGallery.classList.contains('hidden')) {
            expandedGallery.classList.remove('hidden');
            btnToggleGallery.querySelector('span').textContent = '사진 접기';
            btnToggleGallery.querySelector('svg').classList.add('rotate-180');
        } else {
            expandedGallery.classList.add('hidden');
            btnToggleGallery.querySelector('span').textContent = '사진 펼쳐보기';
            btnToggleGallery.querySelector('svg').classList.remove('rotate-180');
        }
    };

    // 3. Valuation Diagram (Assumed deposit value chain)
    const valAlert = document.getElementById('val-alert-container');
    const flowTotal = document.getElementById('flow-total-deposit');
    const flowDiv = document.getElementById('flow-dividend-received');
    const flowAssumed = document.getElementById('flow-assumed-deposit');
    const flowBox = document.getElementById('flow-assumed-box');
    const flowLabel = document.getElementById('flow-assumed-label');
    
    const displayTotal = t.length > 0 ? formatMoney(data.total_daehang_deposit + data.total_non_daehang_deposit) : '0원';
    flowTotal.textContent = displayTotal;
    flowDiv.textContent = formatMoney(data.total_dividend_received);
    flowAssumed.textContent = formatMoney(data.total_assumed_deposit);

    if (b.tenant_status === '인수보증금있음') {
        valAlert.innerHTML = `
            <div class="bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex items-start space-x-2.5 text-rose-700 text-xs">
                <svg class="w-4.5 h-4.5 text-rose-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                <div>
                    <strong class="font-bold text-rose-700 text-sm">주의: 인수 보증금 발생</strong>
                    <p class="text-xs text-rose-600/90 mt-0.5">낙찰 후 추가 인수해야 할 보증금이 <span class="font-bold text-rose-700">${formatMoney(data.total_assumed_deposit)}</span>원 존재합니다. 매수 입찰가 산정에 반드시 참작하십시오.</p>
                </div>
            </div>
        `;
        flowBox.className = "bg-rose-50 border border-rose-200 p-3.5 rounded-lg flex-1 flex flex-col justify-center space-y-1 shadow-sm";
        flowLabel.className = "text-[11px] text-rose-600 font-bold";
        flowAssumed.className = "font-bold text-base text-rose-600";
    } else if (b.tenant_status === '대항력미상') {
        valAlert.innerHTML = `
            <div class="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start space-x-2.5 text-amber-800 text-xs">
                <svg class="w-4.5 h-4.5 text-amber-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                <div>
                    <strong class="font-bold text-amber-800 text-sm">경고: 대항력 미상 임차인 존재</strong>
                    <p class="text-xs text-amber-700 mt-0.5">보증금이 공개되지 않았으나 전입일자가 빨라 대항력이 유력한 미상 임차인이 있습니다.</p>
                </div>
            </div>
        `;
        flowBox.className = "bg-amber-50 border border-amber-200 p-3.5 rounded-lg flex-1 flex flex-col justify-center space-y-1 shadow-sm";
        flowLabel.className = "text-[11px] text-amber-700 font-bold";
        flowAssumed.className = "font-bold text-xs text-amber-700";
        flowAssumed.textContent = "보증금 미상";
    } else {
        valAlert.innerHTML = `
            <div class="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-start space-x-2.5 text-emerald-800 text-xs">
                <svg class="w-4.5 h-4.5 text-emerald-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                <div>
                    <strong class="font-bold text-emerald-700 text-sm">안전 물건 (인수금 없음)</strong>
                    <p class="text-xs text-emerald-600 mt-0.5">말소기준권리 이후 소멸되거나 배당 순위에 의해 전액 수령되어 최종적으로 낙찰인에게 인수되는 채무가 없습니다.</p>
                </div>
            </div>
        `;
        flowBox.className = "bg-emerald-50 border border-emerald-200 p-3.5 rounded-lg flex-1 flex flex-col justify-center space-y-1 shadow-sm";
        flowLabel.className = "text-[11px] text-emerald-600 font-bold";
        flowAssumed.className = "font-bold text-base text-emerald-600";
    }

    // Grid pricing stats
    document.getElementById('val-appraisal').textContent = formatMoney(b.appraisal_value);
    document.getElementById('val-min-price').textContent = formatMoney(b.min_bid_price);
    document.getElementById('val-assumed').textContent = formatMoney(data.total_assumed_deposit);
    document.getElementById('val-net-cost').textContent = formatMoney(b.min_bid_price + (data.total_assumed_deposit || 0));

    // 4. Renters Table Rows
    const tenantsTbody = document.getElementById('tenants-tbody');
    tenantsTbody.innerHTML = '';
    if (t.length === 0) {
        tenantsTbody.innerHTML = `<tr><td colspan="7" class="py-4 text-center text-slate-500 text-xs">법원 신고서상 신고된 임차인이 없습니다.</td></tr>`;
    } else {
        t.forEach(item => {
            const tr = document.createElement('tr');
            tr.className = 'border-b border-slate-200 text-slate-700 hover:bg-slate-50';
            tr.innerHTML = `
                <td class="py-3 px-4 font-bold text-slate-800">${item.tenant_name || '미상'}</td>
                <td class="py-3 px-4">${item.occupied_part || '-'}</td>
                <td class="py-3 px-4">${item.deposit ? item.deposit : '미상'}</td>
                <td class="py-3 px-4">${item.rent || '-'}</td>
                <td class="py-3 px-4">${item.move_in_date || '-'}</td>
                <td class="py-3 px-4">${item.fixed_date || '-'}</td>
                <td class="py-3 px-4">${item.dividend_req_date || '-'}</td>
            `;
            tenantsTbody.appendChild(tr);
        });
    }

    // 5. Sale Spec Summary (Light theme)
    const specAccordion = document.getElementById('accordion-spec');
    if (!spec) {
        specAccordion.innerHTML = `<div class="text-slate-500 text-xs py-4 text-center">명세서 정보가 분석되지 않은 신건입니다.</div>`;
    } else {
        specAccordion.innerHTML = `
            <div class="space-y-4 text-xs text-slate-600">
                <div class="grid grid-cols-2 gap-4 border-b border-slate-200 pb-3 text-slate-700">
                    <div>
                        <span class="text-slate-500 block font-semibold text-[11px]">말소기준 최선순위 권리일</span>
                        <span class="font-bold text-slate-800 text-xs">${spec.top_priority_setting_date || '-'}</span>
                    </div>
                    <div>
                        <span class="text-slate-500 block font-semibold text-[11px]">명세서 작성일자</span>
                        <span class="font-bold text-slate-800 text-xs">${spec.written_date || '-'}</span>
                    </div>
                </div>
                <div class="space-y-1.5">
                    <span class="text-slate-500 block font-bold">명세서 비고란 인수조건 (※ 중요)</span>
                    <p class="text-slate-700 leading-relaxed text-xs whitespace-pre-line bg-slate-50 border border-slate-200 p-3 rounded-lg">${spec.main_remark || '없음'}</p>
                </div>
                <div class="space-y-1.5">
                    <span class="text-slate-500 block font-bold">인수되는 권리 / 매각 제외 물건</span>
                    <p class="text-slate-700 leading-relaxed text-xs bg-slate-50 border border-slate-200 p-3 rounded-lg">${spec.unextinguished_rights || '없음'}</p>
                </div>
            </div>
        `;
    }

    // 6. Detailed texts
    document.getElementById('val-appraisal-summary').textContent = b.appraisal_summary || '등록된 요항표 요약이 없습니다.';
    document.getElementById('val-detail-info').textContent = b.detail_info || '목록 상세 텍스트가 없습니다.';

    // 7. Update Favorite Button UI
    updateFavoriteBtnState(b.court_name, b.case_no, b.item_no);
}

// --- Favorite / Save / Recent Logic ---

function registerFavoriteEvents() {
    btnToggleFavorite.addEventListener('click', () => {
        if (!currentCaseDetail) return;
        const b = currentCaseDetail.basic;
        
        let favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
        const key = `${b.court_name}_${b.case_no}_${b.item_no}`;
        
        const idx = favorites.findIndex(f => `${f.court_name}_${f.case_no}_${f.item_no}` === key);
        if (idx >= 0) {
            favorites.splice(idx, 1);
            localStorage.setItem('favorites', JSON.stringify(favorites));
        } else {
            favorites.push({
                court_name: b.court_name,
                case_no: b.case_no,
                item_no: b.item_no,
                apt_name: b.apt_name,
                min_bid_price: b.min_bid_price,
                appraisal_value: b.appraisal_value,
                uchal_count: b.uchal_count,
                item_type: b.item_type
            });
            localStorage.setItem('favorites', JSON.stringify(favorites));
        }
        
        updateFavoriteBtnState(b.court_name, b.case_no, b.item_no);
        renderMypageLists();
    });
}

function updateFavoriteBtnState(court, caseNo, itemNo) {
    let favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
    const key = `${court}_${caseNo}_${itemNo}`;
    const exists = favorites.some(f => `${f.court_name}_${f.case_no}_${f.item_no}` === key);
    
    if (exists) {
        favoriteStar.className = "w-4 h-4 text-amber-500 fill-current";
        favoriteText.textContent = "관심 물건 등록됨";
        btnToggleFavorite.className = "flex items-center space-x-1.5 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-600 text-xs font-bold shadow-sm";
    } else {
        favoriteStar.className = "w-4 h-4 text-slate-400";
        favoriteText.textContent = "관심 물건 등록";
        btnToggleFavorite.className = "flex items-center space-x-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg hover:border-brand-500 transition-colors text-xs font-bold shadow-sm";
    }
}

// Add to Recent Views
function addToRecentViews(basic) {
    let recents = JSON.parse(localStorage.getItem('recent_views') || '[]');
    const key = `${basic.court_name}_${basic.case_no}_${basic.item_no}`;
    
    recents = recents.filter(r => `${r.court_name}_${r.case_no}_${r.item_no}` !== key);
    recents.unshift({
        court_name: basic.court_name,
        case_no: basic.case_no,
        item_no: basic.item_no,
        apt_name: basic.apt_name,
        min_bid_price: basic.min_bid_price,
        appraisal_value: basic.appraisal_value,
        uchal_count: basic.uchal_count,
        item_type: basic.item_type
    });
    
    if (recents.length > 10) recents.pop();
    localStorage.setItem('recent_views', JSON.stringify(recents));
}

// --- Render My Page Lists ---
function renderMypageLists() {
    // 1. Saved Searches
    const searches = JSON.parse(localStorage.getItem('saved_searches') || '[]');
    mypageSearches.innerHTML = '';
    if (searches.length === 0) {
        mypageSearches.innerHTML = `<div class="text-[11px] text-slate-500 text-center py-4 bg-white border border-slate-200 rounded-lg">저장된 검색 조건이 없습니다.</div>`;
    } else {
        searches.forEach((s, idx) => {
            const div = document.createElement('div');
            div.className = 'p-3 bg-white border border-slate-200 rounded-xl flex justify-between items-center text-xs hover:border-brand-500 cursor-pointer shadow-sm';
            div.innerHTML = `
                <div class="flex-1 min-w-0">
                    <h5 class="font-bold text-slate-800 truncate text-sm">${s.label}</h5>
                    <span class="text-[10px] text-slate-400 font-semibold">${s.date} 저장</span>
                </div>
                <button class="text-xs text-rose-500 hover:text-rose-600 font-bold px-2 btn-delete-search" data-index="${idx}">삭제</button>
            `;
            div.addEventListener('click', (e) => {
                if (e.target.classList.contains('btn-delete-search')) return;
                inputSearch.value = s.params.search || '';
                selectCourt.value = s.params.court || '';
                selectItemType.value = s.params.item_type || '';
                selectSido.value = s.params.sido || '';
                inputStartDate.value = s.params.start_date || '';
                inputEndDate.value = s.params.end_date || '';
                selectEviction.value = s.params.eviction || '';
                rangeProfit.value = s.params.profit || 0;
                labelProfit.textContent = `${rangeProfit.value}%`;
                
                tabSearch.click();
                currentPage = 1;
                loadCases();
            });
            mypageSearches.appendChild(div);
        });
        
        mypageSearches.querySelectorAll('.btn-delete-search').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.getAttribute('data-index'));
                let sList = JSON.parse(localStorage.getItem('saved_searches') || '[]');
                sList.splice(idx, 1);
                localStorage.setItem('saved_searches', JSON.stringify(sList));
                renderMypageLists();
            });
        });
    }

    // 2. Favorites Properties
    const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
    mypageFavorites.innerHTML = '';
    if (favorites.length === 0) {
        mypageFavorites.innerHTML = `<div class="text-[11px] text-slate-500 text-center py-4 bg-white border border-slate-200 rounded-lg">등록된 관심 물건이 없습니다.</div>`;
    } else {
        favorites.forEach(f => {
            const div = document.createElement('div');
            div.className = 'p-3.5 bg-white border border-slate-200 hover:border-brand-500 rounded-xl cursor-pointer flex flex-col space-y-1 text-xs shadow-sm';
            div.innerHTML = `
                <div class="flex justify-between text-[11px] text-slate-400 font-bold">
                    <span class="truncate">${f.court_name}</span>
                    <span>${f.uchal_count}</span>
                </div>
                <h4 class="font-bold text-slate-800 truncate text-sm">${f.apt_name || f.item_type}</h4>
                <div class="flex justify-between text-[11px] text-slate-500">
                    <span>최저가: <strong class="text-rose-600 font-bold">${formatMoney(f.min_bid_price)}</strong></span>
                    <span class="text-brand-600 font-bold font-display">${f.case_no}</span>
                </div>
            `;
            div.addEventListener('click', () => {
                selectedCourt = f.court_name;
                selectedCaseNo = f.case_no;
                selectedItemNo = f.item_no;
                loadCaseDetail(f.court_name, f.case_no, f.item_no);
            });
            mypageFavorites.appendChild(div);
        });
    }

    // 3. Recent Views
    const recents = JSON.parse(localStorage.getItem('recent_views') || '[]');
    mypageRecents.innerHTML = '';
    if (recents.length === 0) {
        mypageRecents.innerHTML = `<div class="text-[11px] text-slate-500 text-center py-4 bg-white border border-slate-200 rounded-lg">최근에 조회한 물건이 없습니다.</div>`;
    } else {
        recents.forEach(r => {
            const div = document.createElement('div');
            div.className = 'p-3.5 bg-white border border-slate-200 hover:border-brand-500 rounded-xl cursor-pointer flex flex-col space-y-1 text-xs shadow-sm';
            div.innerHTML = `
                <div class="flex justify-between text-[11px] text-slate-400 font-bold">
                    <span class="truncate">${r.court_name}</span>
                    <span>${r.uchal_count}</span>
                </div>
                <h4 class="font-bold text-slate-700 truncate text-sm">${r.apt_name || r.item_type}</h4>
                <div class="flex justify-between text-[11px] text-slate-500">
                    <span>최저가: <strong class="text-slate-700 font-bold">${formatMoney(r.min_bid_price)}</strong></span>
                    <span class="text-slate-500 font-bold font-display">${r.case_no}</span>
                </div>
            `;
            div.addEventListener('click', () => {
                selectedCourt = r.court_name;
                selectedCaseNo = r.case_no;
                selectedItemNo = r.item_no;
                loadCaseDetail(r.court_name, r.case_no, r.item_no);
            });
            mypageRecents.appendChild(div);
        });
    }
}

// Start App on DOM load
window.addEventListener('DOMContentLoaded', init);
