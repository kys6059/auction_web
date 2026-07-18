// Global State
let currentPage = 1;
let currentLimit = 24;
let totalCases = 0;
let apiBaseUrl = window.location.protocol === 'file:' ? 'http://localhost:8000' : ''; // 접속 프로토콜에 맞춰 동적 할당

// DOM Elements
const selectCourt = document.getElementById('filter-court');
const selectItemType = document.getElementById('filter-item-type');
const selectSido = document.getElementById('filter-sido');
const containerUchal = document.getElementById('filter-uchal-container');
const inputSearch = document.getElementById('filter-search');
const inputStartDate = document.getElementById('filter-start-date');
const inputEndDate = document.getElementById('filter-end-date');
const selectEviction = document.getElementById('filter-eviction');
const rangeProfit = document.getElementById('filter-profit');
const labelProfit = document.getElementById('label-profit');

const btnApply = document.getElementById('btn-apply');
const btnReset = document.getElementById('btn-reset');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const labelCurrentPage = document.getElementById('current-page');
const selectLimit = document.getElementById('select-limit');

const cardsGrid = document.getElementById('cards-grid');
const loader = document.getElementById('loader');
const emptyState = document.getElementById('empty-state');
const labelTotalCount = document.getElementById('total-count');

const detailModal = document.getElementById('detail-modal');
const btnCloseModal = document.getElementById('btn-close-modal');
const modalBgClose = document.getElementById('modal-bg-close');

// Utility Functions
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
    // 2026.06.16 -> 2026년 06월 16일
    return dateStr.replace(/(\d{4})[-.](\d{2})[-.](\d{2})/, '$1년 $2월 $3일');
}

function getEvictionDifficultyBadge(difficulty) {
    const badges = {
        1: '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">🟢 쉬움 (공실/인도)</span>',
        2: '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">🔵 보통 (소멸임차)</span>',
        3: '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">🟡 주의 (대항력유)</span>',
        4: '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">🔴 경고 (인수보증금)</span>'
    };
    return badges[difficulty] || badges[2];
}

function getTenantStatusBadge(status) {
    const badges = {
        '안전': '<span class="px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/20 text-emerald-400">안전 (인수금없음)</span>',
        '인수보증금있음': '<span class="px-2 py-0.5 rounded text-xs font-medium bg-rose-500/20 text-rose-400">인수보증금 존재</span>',
        '대항력미상': '<span class="px-2 py-0.5 rounded text-xs font-medium bg-amber-500/20 text-amber-400">대항력 미상</span>'
    };
    return badges[status] || '<span class="px-2 py-0.5 rounded text-xs font-medium bg-slate-800 text-slate-400">미분석</span>';
}

// App Initialization
async function init() {
    registerEvents();
    await loadFilters();
    loadCases();
}

function registerEvents() {
    btnApply.addEventListener('click', () => {
        currentPage = 1;
        loadCases();
    });
    btnReset.addEventListener('click', resetFilters);
    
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

    rangeProfit.addEventListener('input', (e) => {
        labelProfit.textContent = `${e.target.value}%`;
    });

    btnCloseModal.addEventListener('click', closeModal);
    modalBgClose.addEventListener('click', closeModal);
}

// Reset Filters
function resetFilters() {
    inputSearch.value = '';
    selectCourt.value = '';
    selectItemType.value = '';
    selectSido.value = '';
    inputStartDate.value = '';
    inputEndDate.value = '';
    selectEviction.value = '';
    rangeProfit.value = 0;
    labelProfit.textContent = '0%';

    // Uncheck Uchal checkboxes
    const uchalChecks = containerUchal.querySelectorAll('input[type="checkbox"]');
    uchalChecks.forEach(cb => cb.checked = false);

    // Uncheck Tenant status
    const tenantChecks = document.querySelectorAll('input[name="tenant_status"]');
    tenantChecks.forEach(cb => cb.checked = false);

    currentPage = 1;
    loadCases();
}

// Load Filters Metadata
async function loadFilters() {
    try {
        const response = await fetch(`${apiBaseUrl}/api/filters`);
        const data = await response.json();
        
        // Courts
        data.courts.forEach(court => {
            const opt = document.createElement('option');
            opt.value = court;
            opt.textContent = court;
            selectCourt.appendChild(opt);
        });

        // Item Types
        data.item_types.forEach(type => {
            const opt = document.createElement('option');
            opt.value = type;
            opt.textContent = type;
            selectItemType.appendChild(opt);
        });

        // Sidos
        data.sidos.forEach(sido => {
            const opt = document.createElement('option');
            opt.value = sido;
            opt.textContent = sido;
            selectSido.appendChild(opt);
        });

        // Uchal counts checkboxes
        data.uchal_counts.forEach(u => {
            const label = document.createElement('label');
            label.className = 'flex items-center space-x-2 text-xs py-0.5 cursor-pointer text-slate-300';
            label.innerHTML = `
                <input type="checkbox" name="exclude_uchal" value="${u}" class="rounded border-slate-800 text-brand-500 focus:ring-brand-500 bg-slate-900">
                <span>${u}</span>
            `;
            containerUchal.appendChild(label);
        });

    } catch (e) {
        console.error("Error loading filters", e);
    }
}

// Gather query parameters from UI
function getQueryString() {
    const params = new URLSearchParams();
    params.append('page', currentPage);
    params.append('limit', currentLimit);

    if (inputSearch.value.trim()) params.append('search', inputSearch.value.trim());
    if (selectCourt.value) params.append('court', selectCourt.value);
    if (selectItemType.value) params.append('item_type', selectItemType.value);
    if (selectSido.value) params.append('sido', selectSido.value);
    if (inputStartDate.value) params.append('start_date', inputStartDate.value);
    if (inputEndDate.value) params.append('end_date', inputEndDate.value);
    if (selectEviction.value) params.append('eviction_difficulty', selectEviction.value);
    
    if (parseInt(rangeProfit.value) > 0) {
        params.append('min_profit_pct', rangeProfit.value);
    }

    // Multiple Exclude Uchal
    const uchalChecks = containerUchal.querySelectorAll('input[name="exclude_uchal"]:checked');
    uchalChecks.forEach(cb => params.append('exclude_uchal', cb.value));

    // Multiple Tenant Status
    const tenantChecks = document.querySelectorAll('input[name="tenant_status"]:checked');
    tenantChecks.forEach(cb => params.append('tenant_status', cb.value));

    return params.toString();
}

// Load Cases
async function loadCases() {
    cardsGrid.innerHTML = '';
    loader.classList.remove('hidden');
    emptyState.classList.add('hidden');
    
    try {
        const query = getQueryString();
        const response = await fetch(`${apiBaseUrl}/api/cases?${query}`);
        const data = await response.json();
        
        loader.classList.add('hidden');
        totalCases = data.total_count;
        labelTotalCount.textContent = totalCases;
        labelCurrentPage.textContent = currentPage;

        if (!data.cases || data.cases.length === 0) {
            emptyState.classList.remove('hidden');
            btnPrev.disabled = true;
            btnNext.disabled = true;
            return;
        }

        renderCards(data.cases);
        
        btnPrev.disabled = currentPage === 1;
        btnNext.disabled = !data.has_more;

    } catch (e) {
        loader.classList.add('hidden');
        emptyState.classList.remove('hidden');
        console.error("Error loading cases", e);
    }
}

// Render Cards to Grid
function renderCards(cases) {
    cases.forEach(c => {
        const card = document.createElement('div');
        card.className = 'glass-card rounded-2xl overflow-hidden shadow-xl cursor-pointer flex flex-col h-full';
        
        // Image URL mapping
        let imgUrl = 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?ixlib=rb-4.0.3&auto=format&fit=crop&w=600&q=80'; // fallback
        if (c.court_name && c.case_no) {
            const yearMatch = c.case_no.match(/^(\d{4})/);
            if (yearMatch) {
                const year = yearMatch[1];
                const filename = `${c.case_no}_${c.item_no || 1}.jpg`;
                imgUrl = `${apiBaseUrl}/images/${encodeURIComponent(c.court_name)}/${year}/${encodeURIComponent(filename)}`;
            }
        }

        const safetyBadge = getTenantStatusBadge(c.tenant_status);
        const difficultyBadge = getEvictionDifficultyBadge(c.eviction_difficulty || 1);

        // Calculate current profit if appraisal > 0
        let profitHtml = '';
        if (c.appraisal_value > 0 && c.tenant_status !== '대항력미상') {
            const assumed = c.total_assumed_deposit || 0;
            const profit = ((c.appraisal_value - assumed - c.min_bid_price) / c.appraisal_value) * 100;
            if (profit > 0) {
                profitHtml = `<span class="bg-indigo-500/10 text-indigo-400 text-xs px-2 py-0.5 rounded font-bold border border-indigo-500/20">수익률 ${Math.round(profit)}%</span>`;
            }
        }

        card.innerHTML = `
            <div class="relative h-48 bg-slate-900 overflow-hidden group">
                <img src="${imgUrl}" alt="대표 이미지" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" onerror="this.src='https://images.unsplash.com/photo-1560518883-ce09059eeffa?ixlib=rb-4.0.3&auto=format&fit=crop&w=600&q=80'">
                <div class="absolute inset-0 bg-gradient-to-t from-slate-950/80 to-transparent"></div>
                <div class="absolute top-3 left-3 flex flex-col space-y-1.5 z-10">
                    ${safetyBadge}
                </div>
                <div class="absolute top-3 right-3 z-10">
                    <span class="bg-slate-900/80 border border-slate-700/50 backdrop-blur text-xs font-semibold px-2.5 py-0.5 rounded-full text-brand-300">${c.uchal_count || '신건'}</span>
                </div>
                <div class="absolute bottom-3 left-3 right-3 z-10 flex justify-between items-end">
                    <span class="text-xs font-bold text-slate-300 bg-slate-950/70 border border-slate-800 px-2 py-0.5 rounded">${c.court_name}</span>
                    <span class="text-xs font-bold text-brand-300 font-display">${c.case_no} [${c.item_no}]</span>
                </div>
            </div>
            
            <div class="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div class="space-y-2">
                    <h3 class="text-sm font-bold text-slate-100 hover:text-brand-400 transition-colors line-clamp-1">${c.apt_name || c.item_type || '아파트'}</h3>
                    <p class="text-xs text-slate-400 line-clamp-1"><svg class="w-3.5 h-3.5 inline mr-1 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>${c.sido} ${c.sigungu || ''} ${c.dong || ''}</p>
                </div>
                
                <div class="grid grid-cols-2 gap-3 bg-slate-900/50 border border-slate-900 p-3 rounded-xl text-xs">
                    <div>
                        <span class="text-slate-500 block">감정평가액</span>
                        <span class="font-semibold text-slate-300">${formatMoney(c.appraisal_value)}</span>
                    </div>
                    <div>
                        <span class="text-slate-500 block">최저매각가</span>
                        <span class="font-bold text-white">${formatMoney(c.min_bid_price)}</span>
                    </div>
                </div>

                <div class="flex items-center justify-between pt-2 border-t border-slate-900">
                    <div class="flex items-center space-x-1.5">
                        ${difficultyBadge}
                    </div>
                    <div class="flex items-center space-x-1.5">
                        ${profitHtml}
                    </div>
                </div>
            </div>
        `;
        
        card.addEventListener('click', () => openDetail(c.court_name, c.case_no, c.item_no));
        cardsGrid.appendChild(card);
    });
}

// Open Detailed Modal
async function openDetail(court, caseNo, itemNo) {
    detailModal.classList.remove('hidden');
    document.body.classList.add('overflow-hidden');
    
    // Clear old details
    document.getElementById('detail-court').textContent = court;
    document.getElementById('detail-case-no').textContent = caseNo;
    document.getElementById('detail-item-no').textContent = itemNo;
    document.getElementById('detail-apt-name').textContent = "상세 정보 분석 중...";
    const content = document.getElementById('detail-content');
    content.innerHTML = `
        <div class="flex flex-col items-center justify-center py-20 space-y-4">
            <div class="w-10 h-10 border-4 border-brand-500/20 border-t-brand-500 rounded-full animate-spin"></div>
            <span class="text-xs text-slate-400">명세서 및 임차인 분석 보고서를 생성하는 중...</span>
        </div>
    `;

    try {
        const response = await fetch(`${apiBaseUrl}/api/cases/${encodeURIComponent(court)}/${encodeURIComponent(caseNo)}/${itemNo}`);
        const data = await response.json();
        renderDetail(data);
    } catch (e) {
        content.innerHTML = `<div class="text-center text-rose-400 py-10">상세 데이터를 불러오는 데 실패했습니다.</div>`;
        console.error(e);
    }
}

// Render Detail Data to Modal
function renderDetail(data) {
    const b = data.basic;
    const h = data.history || [];
    const t = data.tenants || [];
    const spec = data.sale_spec;
    const content = document.getElementById('detail-content');
    
    document.getElementById('detail-apt-name').textContent = b.apt_name || `${b.item_type || '경매 물건'} (목록 ${b.list_no || '1'}번)`;

    // 1. 임차인 분석 결과 요약 카드
    let alertBanner = '';
    let assumedDepositHtml = '';
    
    if (b.tenant_status === '인수보증금있음') {
        alertBanner = `
            <div class="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-start space-x-3 text-rose-300 text-sm">
                <svg class="w-5 h-5 text-rose-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                <div>
                    <h4 class="font-bold text-rose-400">인수할 임차보증금이 존재합니다!</h4>
                    <p class="text-xs text-rose-300/80 mt-1">대항력 있는 임차인의 미배당 보증금 <span class="font-bold text-white">${formatMoney(data.total_assumed_deposit)}</span>이 낙찰인에게 인수되므로 최저가 산정에 주의하십시오.</p>
                </div>
            </div>
        `;
        assumedDepositHtml = `
            <div class="bg-rose-500/10 border border-rose-500/20 p-4 rounded-xl flex justify-between items-center">
                <span class="text-slate-400 font-medium">예상 인수 보증금</span>
                <span class="text-lg font-bold text-rose-400">${formatMoney(data.total_assumed_deposit)}</span>
            </div>
        `;
    } else if (b.tenant_status === '대항력미상') {
        alertBanner = `
            <div class="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 flex items-start space-x-3 text-amber-300 text-sm">
                <svg class="w-5 h-5 text-amber-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                <div>
                    <h4 class="font-bold text-amber-400">대항력 미상 임차인이 확인됩니다.</h4>
                    <p class="text-xs text-amber-300/80 mt-1">임차 보증금이 미상이거나 전입일이 빠르나 법원에 신고가 이루어지지 않은 임차인이 있어 위험 요소가 존재합니다.</p>
                </div>
            </div>
        `;
        assumedDepositHtml = `
            <div class="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl flex justify-between items-center">
                <span class="text-slate-400 font-medium">미상 인수 보증금 리스크</span>
                <span class="text-base font-bold text-amber-400">보증금 액수 미상</span>
            </div>
        `;
    } else {
        alertBanner = `
            <div class="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 flex items-start space-x-3 text-emerald-300 text-sm">
                <svg class="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                <div>
                    <h4 class="font-bold text-emerald-400">인수할 임차보증금이 없는 안전한 물건입니다.</h4>
                    <p class="text-xs text-emerald-300/80 mt-1">임차인의 권리가 말소기준권리보다 늦거나 배당요구를 통해 배당을 전액 수령하여 낙찰인이 물어줄 보증금이 없습니다.</p>
                </div>
            </div>
        `;
        assumedDepositHtml = `
            <div class="bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-xl flex justify-between items-center">
                <span class="text-slate-400 font-medium">예상 인수 보증금</span>
                <span class="text-lg font-bold text-emerald-400">0원 (인수금 없음)</span>
            </div>
        `;
    }

    // 2. 임차인 정보 테이블 렌더링
    let tenantsRows = '';
    if (t.length === 0) {
        tenantsRows = `<tr><td colspan="7" class="py-4 text-center text-slate-500 text-xs">법원 현황조사서상 신고된 임차인이 없습니다.</td></tr>`;
    } else {
        t.forEach(item => {
            tenantsRows += `
                <tr class="border-b border-slate-800 text-slate-300 text-xs hover:bg-slate-900/30">
                    <td class="py-3 px-2 font-bold">${item.tenant_name || '미상'}</td>
                    <td class="py-3 px-2">${item.occupied_part || '전부'}</td>
                    <td class="py-3 px-2">${item.deposit ? item.deposit : '미상'}</td>
                    <td class="py-3 px-2">${item.rent || '-'}</td>
                    <td class="py-3 px-2">${item.move_in_date || '-'}</td>
                    <td class="py-3 px-2">${item.fixed_date || '-'}</td>
                    <td class="py-3 px-2">${item.dividend_req_date || '-'}</td>
                </tr>
            `;
        });
    }

    // 3. 기일 역사 내역 렌더링
    let historyRows = '';
    if (h.length === 0) {
        historyRows = `<tr><td colspan="4" class="py-4 text-center text-slate-500 text-xs">기일 정보가 등록되어 있지 않습니다.</td></tr>`;
    } else {
        h.forEach(item => {
            let resColor = 'text-slate-400';
            if (item.result_status === '유찰') resColor = 'text-amber-400';
            if (item.result_status === '매각' || item.result_status === '매각결정') resColor = 'text-emerald-400';
            
            historyRows += `
                <tr class="border-b border-slate-800 text-slate-300 text-xs hover:bg-slate-900/30">
                    <td class="py-2.5 px-2 font-medium">${formatDate(item.auction_date)}</td>
                    <td class="py-2.5 px-2">${item.date_type || '매각기일'}</td>
                    <td class="py-2.5 px-2 font-bold">${formatMoney(item.min_bid_price)}</td>
                    <td class="py-2.5 px-2 font-bold ${resColor}">${item.result_status || '진행'}</td>
                </tr>
            `;
        });
    }

    // 4. 매각물건명세서 텍스트
    let specHtml = `
        <div class="bg-slate-900/60 border border-slate-800 rounded-xl p-4 text-xs space-y-2 text-slate-400">
            <p>매각물건명세서 정보가 등록되지 않은 신건입니다.</p>
        </div>
    `;
    if (spec) {
        specHtml = `
            <div class="bg-slate-900/60 border border-slate-800 rounded-xl p-4 text-xs space-y-3">
                <div class="grid grid-cols-2 gap-4 border-b border-slate-800 pb-2.5 text-slate-300">
                    <div>
                        <span class="text-slate-500 block">최선순위 설정일자</span>
                        <span class="font-semibold">${spec.top_priority_setting_date || '-'}</span>
                    </div>
                    <div>
                        <span class="text-slate-500 block">명세서 작성일자</span>
                        <span class="font-semibold">${spec.written_date || '-'}</span>
                    </div>
                </div>
                <div class="space-y-1.5">
                    <span class="text-slate-500 block">주요 비고 및 인수 조건 (※ 중요)</span>
                    <p class="text-slate-200 whitespace-pre-line leading-relaxed">${spec.main_remark || '특이 비고 없음'}</p>
                </div>
                <div class="space-y-1.5 border-t border-slate-800/50 pt-2.5">
                    <span class="text-slate-500 block">매각으로 소멸되지 않는 권리 지상권 등</span>
                    <p class="text-slate-300">${spec.unextinguished_rights || '없음'}</p>
                </div>
            </div>
        `;
    }

    content.innerHTML = `
        <!-- Alert banner -->
        ${alertBanner}

        <!-- Two Column Info -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <!-- Basic property info -->
            <div class="space-y-3.5 bg-slate-900/20 border border-slate-900 p-5 rounded-2xl">
                <h3 class="text-sm font-bold text-white border-b border-slate-800 pb-2 flex items-center"><svg class="w-4 h-4 mr-1.5 text-brand-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>경매 기본 정보</h3>
                <div class="grid grid-cols-2 gap-3 text-xs">
                    <div><span class="text-slate-500 block">물건종류</span><span class="font-medium text-slate-200">${b.item_type || '-'}</span></div>
                    <div><span class="text-slate-500 block">담당계</span><span class="font-medium text-slate-200">${b.department || '-'}</span></div>
                    <div><span class="text-slate-500 block">건물면적 (전용)</span><span class="font-medium text-slate-200">${b.building_area || '-'}</span></div>
                    <div><span class="text-slate-500 block">대지권면적</span><span class="font-medium text-slate-200">${b.land_area || '-'}</span></div>
                    <div><span class="text-slate-500 block">사건접수일</span><span class="font-medium text-slate-200">${b.receipt_date || '-'}</span></div>
                    <div><span class="text-slate-500 block">경매개시일</span><span class="font-medium text-slate-200">${b.commencement_date || '-'}</span></div>
                    <div><span class="text-slate-500 block">배당요구종기</span><span class="font-medium text-slate-300 font-bold text-brand-300">${b.dividend_demand_date || '-'}</span></div>
                    <div><span class="text-slate-500 block">청구금액</span><span class="font-medium text-slate-200">${formatMoney(b.claim_amount)}</span></div>
                </div>
                <div class="border-t border-slate-800/50 pt-3 text-xs">
                    <span class="text-slate-500 block">소재지 주소</span>
                    <span class="font-medium text-slate-200 block mt-0.5">${b.address_full}</span>
                </div>
            </div>

            <!-- Price Analysis card -->
            <div class="space-y-4 bg-slate-900/20 border border-slate-900 p-5 rounded-2xl flex flex-col justify-between">
                <div class="space-y-3">
                    <h3 class="text-sm font-bold text-white border-b border-slate-800 pb-2">매각 및 평가액 요약</h3>
                    <div class="grid grid-cols-2 gap-4 text-xs">
                        <div>
                            <span class="text-slate-500 block">감정평가액</span>
                            <span class="text-sm font-bold text-slate-200">${formatMoney(b.appraisal_value)}</span>
                        </div>
                        <div>
                            <span class="text-slate-500 block">최저매각가</span>
                            <span class="text-sm font-bold text-white">${formatMoney(b.min_bid_price)}</span>
                        </div>
                    </div>
                </div>
                <div class="space-y-2 border-t border-slate-800/50 pt-4">
                    ${assumedDepositHtml}
                </div>
            </div>
        </div>

        <!-- Tenants List Section -->
        <div class="space-y-3">
            <h3 class="text-sm font-bold text-white flex items-center justify-between">
                <span>법원 임차인 현황</span>
                <span class="text-xs text-slate-500">정보제공처: 현황조사서 및 명세서</span>
            </h3>
            <div class="overflow-x-auto border border-slate-800 rounded-xl bg-slate-900/10">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-900/80 text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-800">
                            <th class="py-2.5 px-2">임차인명</th>
                            <th class="py-2.5 px-2">점유부분</th>
                            <th class="py-2.5 px-2">임차보증금</th>
                            <th class="py-2.5 px-2">차임 (월세)</th>
                            <th class="py-2.5 px-2">전입일자</th>
                            <th class="py-2.5 px-2">확정일자</th>
                            <th class="py-2.5 px-2">배당요구일</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tenantsRows}
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Sale Spec Section -->
        <div class="space-y-3">
            <h3 class="text-sm font-bold text-white">매각물건명세서 및 권리 변동 요약</h3>
            ${specHtml}
        </div>

        <!-- History Section -->
        <div class="space-y-3">
            <h3 class="text-sm font-bold text-white">진행 기일 내역</h3>
            <div class="overflow-x-auto border border-slate-800 rounded-xl bg-slate-900/10">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-900/80 text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-800">
                            <th class="py-2 px-2">매각기일</th>
                            <th class="py-2 px-2">기일종류</th>
                            <th class="py-2 px-2">최저매각가격</th>
                            <th class="py-2 px-2">기일결과</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${historyRows}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

// Close Modal
function closeModal() {
    detailModal.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
}

// Run App
window.addEventListener('DOMContentLoaded', init);
