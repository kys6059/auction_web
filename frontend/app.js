// Global State
let currentPage = 1;
let currentLimit = 15;
let totalCases = 0;
let apiBaseUrl = window.location.protocol === 'file:' ? 'http://localhost:8888' : ''; // 접속 프로토콜에 맞춰 동적 할당
let selectedCourt = null;
let selectedCaseNo = null;
let selectedItemNo = null;
let currentCaseDetail = null;

// Infinite Scroll Flags
let isLoading = false;
let hasMore = true;

// DOM Elements - Navigation
const tabSearch = document.getElementById('tab-search');
const tabMypage = document.getElementById('tab-mypage');
const paneSearchContainer = document.getElementById('pane-search-container');
const paneMypageContainer = document.getElementById('pane-mypage-container');

// DOM Elements - Splitter
const filterBox = document.getElementById('filter-box');
const splitter = document.getElementById('splitter');
const ewSplitter = document.getElementById('ew-splitter');
const leftPane = document.getElementById('left-pane');

// DOM Elements - Filters
const selectCourt = document.getElementById('filter-court');
const selectItemType = document.getElementById('filter-item-type');
const selectSido = document.getElementById('filter-sido');
const selectSigungu = document.getElementById('filter-sigungu');
const selectStatus = document.getElementById('filter-status');
const inputUchalMin = document.getElementById('filter-uchal-min');
const inputUchalMax = document.getElementById('filter-uchal-max');
const inputSearch = document.getElementById('filter-search');
const inputAppraisalMin = document.getElementById('filter-appraisal-min');
const inputAppraisalMax = document.getElementById('filter-appraisal-max');
const inputMinbidMin = document.getElementById('filter-minbid-min');
const inputMinbidMax = document.getElementById('filter-minbid-max');
const selectEviction = document.getElementById('filter-eviction');
const rangeProfit = document.getElementById('filter-profit');
const labelProfit = document.getElementById('label-profit');
const checkboxHugWaiver = document.getElementById('filter-hug-waiver');
const btnReset = document.getElementById('btn-reset');
const btnApply = document.getElementById('btn-apply');
const btnSaveSearch = document.getElementById('btn-save-search');

let sigunguMap = {};

// DOM Elements - List
const cardsGrid = document.getElementById('cards-grid');
const labelTotalCount = document.getElementById('total-count');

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
function formatCurrency(val) {
    if (val === null || val === undefined || isNaN(val)) return '0';
    return Math.round(val).toLocaleString();
}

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
        0: '⚪ 분석불가',
        1: '🟢 안전',
        2: '🟢 양호',
        3: '🔵 보통',
        4: '🟠 주의',
        5: '🔴 고주의'
    };
    return texts[difficulty] || texts[0];
}

function getEvictionDifficultyColorClass(difficulty) {
    const colors = {
        0: 'bg-slate-50 text-slate-600 border-slate-200',
        1: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        2: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        3: 'bg-blue-50 text-blue-700 border-blue-200',
        4: 'bg-orange-50 text-orange-600 border-orange-200',
        5: 'bg-rose-50 text-rose-600 border-rose-200'
    };
    return colors[difficulty] || colors[0];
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
    registerEwSplitterEvents();
    registerAccordionEvents();
    registerFilterEvents();
    registerFavoriteEvents();
    registerScrollEvents();
    registerImageZoomEvents();
    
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

function registerEwSplitterEvents() {
    if (!ewSplitter || !leftPane) return;
    let isEwDragging = false;
    
    ewSplitter.addEventListener('mousedown', (e) => {
        isEwDragging = true;
        ewSplitter.classList.add('active');
        document.body.style.cursor = 'ew-resize';
        document.body.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', (e) => {
        if (!isEwDragging) return;
        const minWidth = 450;
        const maxWidth = window.innerWidth * 0.7;
        let newWidth = e.clientX;
        if (newWidth < minWidth) newWidth = minWidth;
        if (newWidth > maxWidth) newWidth = maxWidth;
        leftPane.style.width = `${newWidth}px`;
    });

    document.addEventListener('mouseup', () => {
        if (isEwDragging) {
            isEwDragging = false;
            ewSplitter.classList.remove('active');
            document.body.style.cursor = 'default';
            document.body.style.userSelect = 'auto';
        }
    });

    const rightPane = document.getElementById('right-pane');
    if (rightPane) {
        const resizeObserver = new ResizeObserver(entries => {
            for (let entry of entries) {
                const width = entry.contentRect.width;
                const baseWidth = 650; // 기준 너비를 넓혀서 확대 시작 시점을 늦춤
                let scale = width / baseWidth;
                if (scale < 1) scale = 1; 
                if (scale > 1.15) scale = 1.15; // 최대 배율을 1.15배로 대폭 완화
                
                const detailWrapper = document.getElementById('detail-wrapper');
                if (detailWrapper) {
                    detailWrapper.style.zoom = scale;
                }
            }
        });
        resizeObserver.observe(rightPane);
    }
    
    // 왼쪽 리스트 창도 ResizeObserver를 달아서, 초기 렌더링 시 넓어진 너비에 맞춰 폰트가 커지게 하고 창 너비 변화에 항상 동기화되게 함
    if (leftPane) {
        const leftResizeObserver = new ResizeObserver(entries => {
            for (let entry of entries) {
                const width = entry.contentRect.width;
                const minWidth = 450;
                let scale = width / minWidth;
                if (scale < 1) scale = 1;
                if (scale > 1.3) scale = 1.3;
                document.documentElement.style.setProperty('--list-scale', scale);
            }
        });
        leftResizeObserver.observe(leftPane);
    }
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
            loadCases(false);
        }
    });

    selectCourt.addEventListener('change', () => { currentPage = 1; loadCases(false); });
    selectItemType.addEventListener('change', () => { currentPage = 1; loadCases(false); });
    selectSido.addEventListener('change', () => { 
        // Update Sigungu
        const sido = selectSido.value;
        selectSigungu.innerHTML = '<option value="">전체 시/군/구</option>';
        if (sido && sigunguMap[sido]) {
            selectSigungu.disabled = false;
            sigunguMap[sido].forEach(sigungu => {
                const opt = document.createElement('option');
                opt.value = sigungu; opt.textContent = sigungu;
                selectSigungu.appendChild(opt);
            });
        } else {
            selectSigungu.disabled = true;
            selectSigungu.innerHTML = '<option value="">시/도 선택 필요</option>';
        }
        currentPage = 1; 
        loadCases(false); 
    });
    selectSigungu.addEventListener('change', () => { currentPage = 1; loadCases(false); });
    selectStatus.addEventListener('change', () => { currentPage = 1; loadCases(false); });
    selectEviction.addEventListener('change', () => { currentPage = 1; loadCases(false); });
    checkboxHugWaiver.addEventListener('change', () => { currentPage = 1; loadCases(false); });
    document.querySelectorAll('input[name="filter-tenant"]').forEach(cb => {
        cb.addEventListener('change', () => { currentPage = 1; loadCases(false); });
    });
    [inputAppraisalMin, inputAppraisalMax, inputMinbidMin, inputMinbidMax, inputUchalMin, inputUchalMax].forEach(input => {
        if (!input) return;
        input.addEventListener('change', () => { currentPage = 1; loadCases(false); });
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') { currentPage = 1; loadCases(false); }
        });
    });

    rangeProfit.addEventListener('input', (e) => {
        labelProfit.textContent = `${e.target.value}%`;
    });
    rangeProfit.addEventListener('change', () => {
        currentPage = 1;
        loadCases(false);
    });

    btnReset.addEventListener('click', () => {
        inputSearch.value = '';
        selectCourt.value = '';
        selectItemType.value = '';
        selectSido.value = '';
        selectSigungu.value = '';
        selectSigungu.disabled = true;
        selectSigungu.innerHTML = '<option value="">시/도 선택 필요</option>';
        selectStatus.value = '';
        inputUchalMin.value = '';
        inputUchalMax.value = '';
        inputAppraisalMin.value = '';
        inputAppraisalMax.value = '';
        inputMinbidMin.value = '';
        inputMinbidMax.value = '';
        selectEviction.value = '';
        rangeProfit.value = 0;
        labelProfit.textContent = '0%';
        checkboxHugWaiver.checked = false;
        document.querySelectorAll('input[name="filter-tenant"]').forEach(cb => cb.checked = false);
        currentPage = 1;
        loadCases(false);
    });

    // Save Search Query to LocalStorage
    btnSaveSearch.addEventListener('click', () => {
        const queryLabel = inputSearch.value.trim() || `${selectCourt.value || '전체법원'} - ${selectItemType.value || '전체종류'}`;
        const tenantFilters = Array.from(document.querySelectorAll('input[name="filter-tenant"]:checked')).map(cb => cb.value);
        const queryObj = {
            search: inputSearch.value.trim(),
            court: selectCourt.value,
            item_type: selectItemType.value,
            sido: selectSido.value,
            sigungu: selectSigungu.value,
            status: selectStatus.value,
            uchal_min: inputUchalMin.value,
            uchal_max: inputUchalMax.value,
            appraisal_min: inputAppraisalMin.value,
            appraisal_max: inputAppraisalMax.value,
            minbid_min: inputMinbidMin.value,
            minbid_max: inputMinbidMax.value,
            eviction: selectEviction.value,
            profit: rangeProfit.value,
            tenant: tenantFilters,
            hug_waiver: checkboxHugWaiver.checked
        };
        
        let searches = JSON.parse(localStorage.getItem('saved_searches') || '[]');
        searches.push({ label: queryLabel, date: new Date().toLocaleDateString(), params: queryObj });
        localStorage.setItem('saved_searches', JSON.stringify(searches));
        alert('현재 검색 조건이 마이페이지에 저장되었습니다.');
        renderMypageLists();
    });
}

// 5. Infinite Scroll Event Binding
function registerScrollEvents() {
    paneSearchContainer.addEventListener('scroll', () => {
        if (isLoading || !hasMore) return;
        
        if (paneSearchContainer.scrollTop + paneSearchContainer.clientHeight >= paneSearchContainer.scrollHeight - 40) {
            currentPage++;
            loadCases(true);
        }
    });
}

// 6. Image Zoom Modal Event Binding
function registerImageZoomEvents() {
    const imagesGrid = document.getElementById('bm-images-grid');
    const imageModal = document.getElementById('image-modal');
    const modalImg = document.getElementById('modal-img');

    if (!imagesGrid || !imageModal || !modalImg) return;

    imagesGrid.addEventListener('click', (e) => {
        if (e.target && e.target.tagName === 'IMG') {
            modalImg.src = e.target.src;
            imageModal.classList.remove('hidden');
            // scale micro-animation
            modalImg.classList.add('scale-95');
            setTimeout(() => {
                modalImg.classList.remove('scale-95');
                modalImg.classList.add('scale-100');
            }, 10);
        }
    });

    imageModal.addEventListener('click', () => {
        modalImg.classList.remove('scale-100');
        modalImg.classList.add('scale-95');
        setTimeout(() => {
            imageModal.classList.add('hidden');
        }, 150);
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
        
        sigunguMap = data.sigungu_map || {};
        
        // uchal_counts dropdown removed since we use min/max inputs
    } catch (e) {
        console.error("Error loading filters", e);
    }
}

// --- Load Cases to List (Left Pane) with Infinite Scroll ---
async function loadCases(append = false) {
    if (isLoading) return;
    isLoading = true;
    
    let scrollLoader = document.getElementById('scroll-loader');
    if (!scrollLoader) {
        scrollLoader = document.createElement('div');
        scrollLoader.id = 'scroll-loader';
        scrollLoader.className = 'py-4 flex justify-center items-center shrink-0';
        scrollLoader.innerHTML = '<div class="w-6 h-6 border-2 border-brand-500/20 border-t-brand-500 rounded-full animate-spin"></div>';
    }
    
    if (!append) {
        cardsGrid.innerHTML = '';
        currentPage = 1;
        hasMore = true;
        cardsGrid.appendChild(scrollLoader);
    } else {
        cardsGrid.appendChild(scrollLoader);
    }
    
    try {
        const queryParams = new URLSearchParams({
            page: currentPage,
            limit: currentLimit
        });

        if (inputSearch.value.trim()) queryParams.append('search', inputSearch.value.trim());
        if (selectCourt.value) queryParams.append('court', selectCourt.value);
        if (selectItemType.value) queryParams.append('item_type', selectItemType.value);
        if (selectSido.value) queryParams.append('sido', selectSido.value);
        if (selectSigungu.value) queryParams.append('sigungu', selectSigungu.value);
        if (selectStatus.value) queryParams.append('result_status', selectStatus.value);
        if (inputUchalMin.value) queryParams.append('uchal_min', inputUchalMin.value);
        if (inputUchalMax.value) queryParams.append('uchal_max', inputUchalMax.value);
        if (inputAppraisalMin.value) queryParams.append('appraisal_min', inputAppraisalMin.value);
        if (inputAppraisalMax.value) queryParams.append('appraisal_max', inputAppraisalMax.value);
        if (inputMinbidMin.value) queryParams.append('min_bid_min', inputMinbidMin.value);
        if (inputMinbidMax.value) queryParams.append('min_bid_max', inputMinbidMax.value);
        if (selectEviction.value) queryParams.append('eviction_difficulty', selectEviction.value);
        if (parseInt(rangeProfit.value) > 0) queryParams.append('min_profit_pct', rangeProfit.value);
        if (checkboxHugWaiver.checked) queryParams.append('hug_waiver', 'true');
        
        document.querySelectorAll('input[name="filter-tenant"]:checked').forEach(cb => {
            queryParams.append('tenant_status', cb.value);
        });

        const response = await fetch(`${apiBaseUrl}/api/cases?${queryParams.toString()}`);
        const data = await response.json();
        
        if (scrollLoader.parentNode) {
            scrollLoader.parentNode.removeChild(scrollLoader);
        }
        
        totalCases = data.total_count;
        labelTotalCount.textContent = totalCases;
        hasMore = data.has_more;

        if (!data.cases || data.cases.length === 0) {
            if (!append) {
                cardsGrid.innerHTML = `<div class="text-sm text-slate-500 text-center py-10">조건에 일치하는 경매 사건이 없습니다.</div>`;
            }
            isLoading = false;
            return;
        }

        renderListItems(data.cases);
        isLoading = false;

    } catch (e) {
        if (scrollLoader.parentNode) {
            scrollLoader.parentNode.removeChild(scrollLoader);
        }
        if (!append) {
            cardsGrid.innerHTML = `<div class="text-sm text-rose-500 text-center py-10">목록을 로딩하지 못했습니다.</div>`;
        }
        isLoading = false;
        console.error("Error loading cases", e);
    }
}

// --- Render List Items in Left Pane ---
function renderListItems(cases) {
    cases.forEach(c => {
        const item = document.createElement('div');
        item.className = 'p-3 bg-white border border-slate-200 hover:border-brand-500 hover:bg-brand-50/20 rounded-xl cursor-pointer transition-all flex flex-col gap-2.5 shrink-0 shadow-sm';
        
        const safetyBadge = getTenantStatusBadge(c.tenant_status);
        const difficultyText = getEvictionDifficultyText(c.eviction_difficulty || 0);
        const difficultyLabel = difficultyText.replace(/^[^\s]+\s+/, '').split(' (')[0];
        const diffColorClass = getEvictionDifficultyColorClass(c.eviction_difficulty || 0);

        if (selectedCourt === c.court_name && selectedCaseNo === c.case_no && selectedItemNo === c.item_no) {
            item.classList.add('border-brand-500', 'bg-brand-50/20');
        }

        const isSold = c.status === '매각';
        const isFailed = c.status === '유찰';
        const statusHtml = isSold ? `<span class="text-emerald-600 font-bold whitespace-nowrap">매각 ${formatCurrency(c.sale_price)}</span>` : 
                           isFailed ? `<span class="text-rose-500 font-bold whitespace-nowrap">${c.status}</span>` : 
                           (c.status && c.status !== '진행') ? `<span class="text-slate-600 font-bold whitespace-nowrap">${c.status}</span>` : '';
                           
        const address = c.address_full || `${c.sido || ''} ${c.sigungu || ''} ${c.dong || ''} ${c.apt_name || ''}`.trim();

        // Calculate Pct & D-day
        const appraisal = parseFloat(c.appraisal_value) || 0;
        const minBid = parseFloat(c.min_bid_price) || 0;
        let pct = 0;
        if (appraisal > 0) {
            pct = Math.round((minBid / appraisal) * 100);
        }

        // Calculate Minimum Profit Pct
        const assumedDeposit = parseFloat(c.total_assumed_deposit) || 0;
        const actualValue = appraisal - assumedDeposit;
        const profitValue = actualValue - minBid;
        let profitPctHtml = '-';
        if (c.is_collection_failed) {
            profitPctHtml = `<span class="text-rose-500 font-bold mt-1 text-[calc(10.5px*var(--list-scale,1))] whitespace-nowrap">판단불가</span>`;
        } else if (c.is_analysis_failed) {
            profitPctHtml = `<span class="text-rose-500 font-bold mt-1 text-[calc(10.5px*var(--list-scale,1))] whitespace-nowrap">분석 불가</span>`;
        } else if (appraisal > 0) {
            const profitPct = Math.round((profitValue / appraisal) * 100);
            if (profitPct > 0) {
                profitPctHtml = `<span class="text-blue-500 font-bold mt-1 text-[calc(10.5px*var(--list-scale,1))] whitespace-nowrap">예상+${profitPct}%</span>`;
            } else {
                profitPctHtml = `<span class="text-slate-500 font-bold mt-1 text-[calc(10.5px*var(--list-scale,1))] whitespace-nowrap">예상${profitPct}%</span>`;
            }
        }

        let ddayHtml = '';
        let shortDate = '-';
        if (c.auction_date) {
            shortDate = c.auction_date.substring(2, 10).replace(/-/g, '.');
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const adParts = c.auction_date.substring(0, 10).split('-');
            if (adParts.length === 3) {
                const targetDate = new Date(parseInt(adParts[0]), parseInt(adParts[1])-1, parseInt(adParts[2]));
                const diffTime = targetDate - today;
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                
                if (diffDays > 0) {
                    ddayHtml = `<span class="text-rose-500 font-bold text-[calc(11px*var(--list-scale,1))]">입찰 ${diffDays}일전</span>`;
                } else if (diffDays === 0) {
                    ddayHtml = `<span class="text-rose-500 font-bold text-[calc(11px*var(--list-scale,1))]">오늘 입찰</span>`;
                } else {
                    ddayHtml = `<span class="text-slate-400 text-[calc(11px*var(--list-scale,1))]">기일 지남</span>`;
                }
            }
        }

        item.innerHTML = `
            <div class="flex flex-col w-full gap-2">
                <div class="flex justify-between items-start w-full gap-2">
                    <div class="flex flex-col min-w-0 flex-1 pr-2">
                        <div class="text-[calc(11px*var(--list-scale,1))] text-slate-500 mb-0.5">${c.item_type || '경매물건'}</div>
                        <div class="flex items-center gap-2 mb-1 flex-wrap">
                            <span class="text-[calc(15px*var(--list-scale,1))] text-blue-600 font-extrabold font-display">${c.case_no} <span class="text-rose-500">(${c.item_no})</span></span>
                            <span class="px-1.5 py-0.5 rounded font-bold text-[calc(10px*var(--list-scale,1))] border ${diffColorClass}">${difficultyLabel}</span>
                        </div>
                    </div>

                    <div class="flex gap-4 shrink-0 items-start">
                        <div class="flex flex-col gap-1.5">
                            <div class="flex items-center justify-end gap-1.5">
                                <span class="px-1 py-0.5 bg-black text-white text-[calc(9px*var(--list-scale,1))] rounded font-bold leading-none">감</span>
                                <span class="text-slate-700 text-[calc(12.5px*var(--list-scale,1))] text-right w-[calc(75px*var(--list-scale,1))]">${formatCurrency(c.appraisal_value)}</span>
                            </div>
                            <div class="flex items-center justify-end gap-1.5">
                                <span class="px-1 py-0.5 bg-blue-500 text-white text-[calc(9px*var(--list-scale,1))] rounded font-bold leading-none">저</span>
                                <span class="text-blue-500 font-bold text-[calc(12.5px*var(--list-scale,1))] text-right w-[calc(75px*var(--list-scale,1))]">${formatCurrency(c.min_bid_price)}</span>
                            </div>
                        </div>

                        <div class="flex flex-col gap-1 min-w-[calc(55px*var(--list-scale,1))] text-right text-[calc(11.5px*var(--list-scale,1))] text-slate-500 pt-0.5 items-end">
                            <span>${c.uchal_count || '신건'}</span>
                            <span>(${pct}%)</span>
                            ${profitPctHtml}
                        </div>

                        <div class="flex flex-col gap-1 min-w-[calc(60px*var(--list-scale,1))] text-right text-[calc(11.5px*var(--list-scale,1))] pt-0.5 items-end">
                            <span class="text-slate-600">${shortDate}</span>
                            ${ddayHtml}
                            ${statusHtml}
                        </div>
                    </div>
                </div>
                <div class="text-[calc(11.5px*var(--list-scale,1))] text-slate-800 leading-snug break-keep w-full truncate" title="${address}">
                    ${address}
                </div>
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
    const rightPane = document.getElementById('right-pane');
    const savedScrollTop = rightPane ? rightPane.scrollTop : 0;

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

        // 이전 스크롤 위치 복원
        if (rightPane) {
            setTimeout(() => {
                rightPane.scrollTop = savedScrollTop;
            }, 0);
        }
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
    document.getElementById('bm-date').textContent = formatDate(b.auction_date);
    document.getElementById('bm-department').textContent = `*${b.department || '경매계'}`;

    // Table values mapping
    if (document.getElementById('bm-address-full')) document.getElementById('bm-address-full').textContent = b.address_full;
    if (document.getElementById('bm-address-road')) document.getElementById('bm-address-road').textContent = b.address_full;
    if (document.getElementById('bm-appraisal')) document.getElementById('bm-appraisal').textContent = b.appraisal_value ? `${b.appraisal_value.toLocaleString()}원` : '-';
    if (document.getElementById('bm-min-price')) document.getElementById('bm-min-price').textContent = b.min_bid_price ? `${b.min_bid_price.toLocaleString()}원` : '-';
    
    if (b.appraisal_value > 0 && document.getElementById('bm-min-price-pct')) {
        const pct = Math.round((b.min_bid_price / b.appraisal_value) * 100);
        document.getElementById('bm-min-price-pct').textContent = `(${pct}% 최저가) ${b.uchal_count || '신건'}`;
    }

    if (document.getElementById('bm-item-type')) document.getElementById('bm-item-type').textContent = b.item_type || '-';
    if (document.getElementById('bm-deposit')) document.getElementById('bm-deposit').textContent = b.bid_deposit ? `${b.bid_deposit.toLocaleString()}원` : '-';
    if (document.getElementById('bm-land-area')) document.getElementById('bm-land-area').textContent = b.land_area || '-';
    if (document.getElementById('bm-building-area')) document.getElementById('bm-building-area').textContent = b.building_area || '-';
    if (document.getElementById('bm-sale-type')) document.getElementById('bm-sale-type').textContent = b.list_type || '토지·건물 일괄매각';
    if (document.getElementById('bm-commencement-date')) document.getElementById('bm-commencement-date').textContent = b.commencement_date || '-';
    if (document.getElementById('bm-claim-amount')) document.getElementById('bm-claim-amount').textContent = b.claim_amount ? `${b.claim_amount.toLocaleString()}원` : '0원';
    if (document.getElementById('bm-case-name')) document.getElementById('bm-case-name').textContent = b.item_note ? b.item_note.split('\n')[0] : '부동산경매';
    if (document.getElementById('bm-dividend-date')) document.getElementById('bm-dividend-date').textContent = b.dividend_demand_date || '-';

    if (document.getElementById('bm-owner')) document.getElementById('bm-owner').textContent = b.owner || '미상';
    if (document.getElementById('bm-debtor')) document.getElementById('bm-debtor').textContent = b.debtor || '미상';
    if (document.getElementById('bm-creditor')) document.getElementById('bm-creditor').textContent = b.creditor || '미상';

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

    // 2. Images Gallery (Show exactly 5 images in a single row)
    const imagesGrid = document.getElementById('bm-images-grid');
    imagesGrid.innerHTML = '';

    let year = '';
    const yearMatch = b.case_no.match(/^(\d{4})/);
    if (yearMatch) year = yearMatch[1];
    
    for (let i = 1; i <= 5; i++) {
        const img = document.createElement('img');
        const filename = i === 1 ? `${b.case_no}_${b.item_no || 1}.jpg` : `${b.case_no}_${b.item_no || 1}_${i}.jpg`;
        img.src = `${apiBaseUrl}/images/${encodeURIComponent(b.court_name)}/${year}/${encodeURIComponent(filename)}`;
        img.alt = '경매 사진';
        img.className = 'aspect-[4/3] w-full object-cover rounded-lg border border-slate-200 bg-slate-100 shadow-sm';
        img.onerror = function() {
            if (i > 1) {
                this.style.display = 'none';
            } else {
                this.src = 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?ixlib=rb-4.0.3&auto=format&fit=crop&w=300&q=80';
            }
        };
        imagesGrid.appendChild(img);
    }

    // 3. Valuation Diagram (Assumed deposit value chain & Formula)
    const valAlert = document.getElementById('val-alert-container');
    const minBidPrice = b.min_bid_price || 0;
    const appraisalValue = b.appraisal_value || 0;
    const assumedDeposit = data.total_assumed_deposit || 0;
    const daehangDeposit = data.total_daehang_deposit || 0;
    const dividendReceived = data.total_dividend_received || 0;
    const hasInvalidDemand = data.has_invalid_dividend_demand || false;
    const hasUnknownDeposit = data.has_unknown_deposit || false;
    const hasUnconfirmedDaehang = data.has_unconfirmed_daehang || false;
    const hasShamTenantFamily = data.has_sham_tenant_family_warning || false;
    const hasHugWaiverApplied = data.has_hug_waiver_applied || false;
    const isAnalysisFailed = data.is_analysis_failed || false;
    const isCollectionFailed = data.is_collection_failed || false;
    
    const actualValue = appraisalValue - assumedDeposit;
    const profitValue = actualValue - minBidPrice;
    
    let pct = 0;
    let profitPct = 0;
    if (appraisalValue > 0 && minBidPrice > 0) {
        pct = Math.round((minBidPrice / appraisalValue) * 100);
    }
    if (appraisalValue > 0) {
        profitPct = Math.round((profitValue / appraisalValue) * 100);
    }
    const uchalStr = b.uchal_count ? b.uchal_count : '신건';
    const profitPctStr = profitPct > 0 ? `+${profitPct}%` : `${profitPct}%`;
    
    // --- [1] 가치 분석 요약 매핑 ---
    document.getElementById('summaryAppraisal').textContent = formatCurrency(appraisalValue) + '원';
    
    const daehangEl = document.getElementById('summaryDaehang');
    if (daehangEl) daehangEl.textContent = formatCurrency(daehangDeposit) + '원';
    const dividendEl = document.getElementById('summaryDividend');
    if (dividendEl) dividendEl.textContent = '- ' + formatCurrency(dividendReceived) + '원';
    
    const warningEl = document.getElementById('summaryInvalidDemandWarning');
    if (warningEl) warningEl.style.display = hasInvalidDemand ? 'inline-block' : 'none';
    
    const unknownWarningEl = document.getElementById('summaryUnknownDepositWarning');
    if (unknownWarningEl) unknownWarningEl.style.display = hasUnknownDeposit ? 'inline-block' : 'none';

    const unconfirmedDaehangWarningEl = document.getElementById('summaryUnconfirmedDaehangWarning');
    if (unconfirmedDaehangWarningEl) unconfirmedDaehangWarningEl.style.display = hasUnconfirmedDaehang ? 'inline-block' : 'none';
    
    const shamWarningEl = document.getElementById('summaryShamTenantWarning');
    if (shamWarningEl) shamWarningEl.style.display = hasShamTenantFamily ? 'inline-block' : 'none';
    
    const hugWaiverEl = document.getElementById('summaryHugWaiver');
    if (hugWaiverEl) hugWaiverEl.style.display = hasHugWaiverApplied ? 'inline-block' : 'none';
    
    // 명도 난이도 및 대항력 없는 임차인 정보 렌더링
    const evictionDifficulty = b.eviction_difficulty !== undefined && b.eviction_difficulty !== null ? b.eviction_difficulty : 0;
    const nonDaehangCount = b.non_daehang_tenant_count || 0;
    const nonDaehangDeposit = b.total_non_daehang_deposit || 0;
    const difficultyNames = { 0: "분석 불가", 1: "안전", 2: "양호", 3: "보통", 4: "주의", 5: "고주의" };
    const difficultyName = difficultyNames[evictionDifficulty] || "분석 불가";
    
    const diffEl = document.getElementById('summaryEvictionDifficulty');
    if (diffEl) {
        diffEl.textContent = `명도 난이도: ${difficultyName}`;
        diffEl.style.display = 'inline-block';
    }
    
    const nonDaehangEl = document.getElementById('summaryNonDaehangInfo');
    if (nonDaehangEl) {
        if (nonDaehangCount > 0) {
            nonDaehangEl.textContent = `⚠️ 대항력 없는 임차인: ${nonDaehangCount}가구 (${formatCurrency(nonDaehangDeposit)}원)`;
            nonDaehangEl.style.display = 'inline-block';
        } else {
            nonDaehangEl.style.display = 'none';
        }
    }
    
    document.getElementById('summaryMinBid').innerHTML = `${formatCurrency(minBidPrice)}원<div class="text-xs font-semibold text-rose-500 mt-1">(${pct}%, ${uchalStr})</div>`;
    
    const summaryAssumed = document.getElementById('summaryAssumed');
    const summaryActual = document.getElementById('summaryActual');
    const summaryProfit = document.getElementById('summaryProfit');

    if (isCollectionFailed) {
        summaryAssumed.textContent = '판단불가';
        summaryAssumed.className = "text-rose-600 font-bold text-sm mb-1";
        summaryActual.textContent = '판단불가';
        summaryActual.className = "font-bold text-rose-600 text-xs";
        summaryProfit.innerHTML = '판단불가';
        summaryProfit.className = "font-bold text-rose-600 text-xs";
    } else if (isAnalysisFailed) {
        summaryAssumed.textContent = '알 수 없음';
        summaryAssumed.className = "text-rose-600 font-bold text-sm mb-1";
        summaryActual.textContent = '분석 불가';
        summaryActual.className = "font-bold text-rose-600 text-xs";
        summaryProfit.innerHTML = '분석 불가';
        summaryProfit.className = "font-bold text-rose-600 text-xs";
    } else if (hasUnknownDeposit) {
        summaryAssumed.textContent = formatCurrency(assumedDeposit) + '원 + α(미상)';
        summaryAssumed.className = "text-rose-600 font-bold text-sm mb-1";
        summaryActual.textContent = '판단할 수 없음';
        summaryActual.className = "font-bold text-rose-600 text-xs";
        summaryProfit.innerHTML = '판단할 수 없음';
        summaryProfit.className = "font-bold text-rose-600 text-xs";
    } else {
        summaryAssumed.textContent = formatCurrency(assumedDeposit) + '원';
        summaryAssumed.className = assumedDeposit > 0 ? "text-rose-600 font-bold text-sm mb-1" : "text-slate-400 font-bold text-sm mb-1";
        summaryActual.textContent = formatCurrency(actualValue) + '원';
        summaryActual.className = "font-bold text-emerald-600 text-xs";
        
        summaryProfit.innerHTML = `${formatCurrency(profitValue)}원<div class="text-[10px] font-bold mt-0.5">(${profitPctStr})</div>`;
        summaryProfit.className = profitValue < 0 ? "font-bold text-rose-600 text-xs" : "font-bold text-amber-600 text-xs";
    }

    // --- [2] 실제 매각 결과 분석 매핑 ---
    const saleContainerEl = document.getElementById('saleSummaryContainer');
    if (saleContainerEl) {
        if (data.fin_sale && b.sale_price) {
            saleContainerEl.classList.remove('hidden');
            const salePrice = b.sale_price || 0;
            const saleAssumedDeposit = data.fin_sale.total_assumed_deposit || 0;
            const saleDaehangDeposit = data.fin_sale.total_daehang_deposit || 0;
            const saleDividendReceived = data.fin_sale.total_dividend_received || 0;
            
            const saleActualValue = appraisalValue - saleAssumedDeposit;
            const saleProfitValue = saleActualValue - salePrice;
            
            let saleProfitPct = 0;
            if (appraisalValue > 0) {
                saleProfitPct = Math.round((saleProfitValue / appraisalValue) * 100);
            }
            const saleProfitPctStr = saleProfitPct > 0 ? `+${saleProfitPct}%` : `${saleProfitPct}%`;
            
            const saleHasInvalidDemand = data.fin_sale.has_invalid_dividend_demand || false;
            const saleHasUnknownDeposit = data.fin_sale.has_unknown_deposit || false;
            const saleHasUnconfirmedDaehang = data.fin_sale.has_unconfirmed_daehang || false;
            const saleHasShamTenantFamily = data.fin_sale.has_sham_tenant_family_warning || false;
            const saleHasHugWaiverApplied = data.fin_sale.has_hug_waiver_applied || false;
            const saleIsAnalysisFailed = data.fin_sale.is_analysis_failed || false;
            
            const saleInvalidEl = document.getElementById('saleSummaryInvalidDemandWarning');
            if (saleInvalidEl) saleInvalidEl.style.display = saleHasInvalidDemand ? 'inline-block' : 'none';
            
            const saleUnknownEl = document.getElementById('saleSummaryUnknownDepositWarning');
            if (saleUnknownEl) saleUnknownEl.style.display = saleHasUnknownDeposit ? 'inline-block' : 'none';
            
            const saleUnconfirmedEl = document.getElementById('saleSummaryUnconfirmedDaehangWarning');
            if (saleUnconfirmedEl) saleUnconfirmedEl.style.display = saleHasUnconfirmedDaehang ? 'inline-block' : 'none';
            
            const saleShamEl = document.getElementById('saleSummaryShamTenantWarning');
            if (saleShamEl) saleShamEl.style.display = saleHasShamTenantFamily ? 'inline-block' : 'none';
            
            const saleHugEl = document.getElementById('saleSummaryHugWaiver');
            if (saleHugEl) saleHugEl.style.display = saleHasHugWaiverApplied ? 'inline-block' : 'none';
            
            const saleDiffEl = document.getElementById('saleSummaryEvictionDifficulty');
            if (saleDiffEl) {
                saleDiffEl.textContent = `명도 난이도: ${difficultyName}`;
                saleDiffEl.style.display = 'inline-block';
            }
            
            const saleNonDaehangEl = document.getElementById('saleSummaryNonDaehangInfo');
            if (saleNonDaehangEl) {
                if (nonDaehangCount > 0) {
                    saleNonDaehangEl.textContent = `⚠️ 대항력 없는 임차인: ${nonDaehangCount}가구 (${formatCurrency(nonDaehangDeposit)}원)`;
                    saleNonDaehangEl.style.display = 'inline-block';
                } else {
                    saleNonDaehangEl.style.display = 'none';
                }
            }

            document.getElementById('saleSummaryAppraisal').textContent = formatCurrency(appraisalValue) + '원';
            document.getElementById('saleSummaryDaehang').textContent = formatCurrency(saleDaehangDeposit) + '원';
            document.getElementById('saleSummaryDividend').textContent = '- ' + formatCurrency(saleDividendReceived) + '원';
            document.getElementById('saleSummaryMinBid').textContent = formatCurrency(salePrice) + '원';
            
            const saleSummaryAssumed = document.getElementById('saleSummaryAssumed');
            const saleSummaryActual = document.getElementById('saleSummaryActual');
            const saleSummaryProfit = document.getElementById('saleSummaryProfit');

            if (isCollectionFailed) {
                saleSummaryAssumed.textContent = '판단불가';
                saleSummaryAssumed.className = "text-rose-600 font-bold text-sm mb-1";
                saleSummaryActual.textContent = '판단불가';
                saleSummaryActual.className = "font-bold text-rose-600 text-xs";
                saleSummaryProfit.innerHTML = '판단불가';
                saleSummaryProfit.className = "font-bold text-rose-600 text-xs";
            } else if (saleIsAnalysisFailed) {
                saleSummaryAssumed.textContent = '알 수 없음';
                saleSummaryAssumed.className = "text-rose-600 font-bold text-sm mb-1";
                saleSummaryActual.textContent = '분석 불가';
                saleSummaryActual.className = "font-bold text-rose-600 text-xs";
                saleSummaryProfit.innerHTML = '분석 불가';
                saleSummaryProfit.className = "font-bold text-rose-600 text-xs";
            } else if (saleHasUnknownDeposit) {
                saleSummaryAssumed.textContent = formatCurrency(saleAssumedDeposit) + '원 + α(미상)';
                saleSummaryAssumed.className = "text-rose-600 font-bold text-sm mb-1";
                saleSummaryActual.textContent = '판단할 수 없음';
                saleSummaryActual.className = "font-bold text-rose-600 text-xs";
                saleSummaryProfit.innerHTML = '판단할 수 없음';
                saleSummaryProfit.className = "font-bold text-rose-600 text-xs";
            } else {
                saleSummaryAssumed.textContent = formatCurrency(saleAssumedDeposit) + '원';
                saleSummaryAssumed.className = saleAssumedDeposit > 0 ? "text-rose-600 font-bold text-sm mb-1" : "text-slate-400 font-bold text-sm mb-1";
                saleSummaryActual.textContent = formatCurrency(saleActualValue) + '원';
                saleSummaryActual.className = "font-bold text-emerald-600 text-xs";
                
                saleSummaryProfit.innerHTML = `${formatCurrency(saleProfitValue)}원<div class="text-[10px] font-bold mt-0.5">(${saleProfitPctStr})</div>`;
                saleSummaryProfit.className = saleProfitValue < 0 ? "font-bold text-rose-600 text-xs" : "font-bold text-amber-600 text-xs";
            }
        } else {
            saleContainerEl.classList.add('hidden');
        }
    }

    // --- [3] 상단 경고창 안내 배너 (요청에 의해 미사용 처리) ---
    if (valAlert) {
        valAlert.innerHTML = '';
        valAlert.style.display = 'none';
    }

    if (document.getElementById('val-appraisal')) document.getElementById('val-appraisal').textContent = formatMoney(b.appraisal_value);
    if (document.getElementById('val-min-price')) document.getElementById('val-min-price').textContent = formatMoney(b.min_bid_price);
    if (document.getElementById('val-assumed')) document.getElementById('val-assumed').textContent = formatMoney(data.total_assumed_deposit);
    if (document.getElementById('val-net-cost')) document.getElementById('val-net-cost').textContent = formatMoney(b.min_bid_price + (data.total_assumed_deposit || 0));

    const tenantsTbody = document.getElementById('tenants-tbody');
    tenantsTbody.innerHTML = '';
    if (t.length === 0) {
        tenantsTbody.innerHTML = `<tr><td colspan="11" class="py-4 text-center font-bold text-rose-600 text-sm">수집 실패</td></tr>`;
    } else {
        t.forEach(item => {
            const tr = document.createElement('tr');
            tr.className = 'border-b border-slate-200 text-slate-700 hover:bg-slate-50';
            
            let daehangHtml = '-';
            if (item.daehangryeok === '있음') {
                daehangHtml = `<span class="text-red-600 font-extrabold">있음</span>`;
            } else if (item.daehangryeok === '없음(후순위)') {
                daehangHtml = `<span class="text-blue-400 font-bold">없음(후순위)</span>`;
            } else if (item.daehangryeok === '확인불가') {
                daehangHtml = `<span class="text-amber-600 font-semibold">확인불가</span>`;
            } else if (item.daehangryeok) {
                daehangHtml = `<span>${item.daehangryeok}</span>`;
            }

            tr.innerHTML = `
                <td class="py-2 px-3 font-bold text-slate-800">${item.tenant_name || '미상'}</td>
                <td class="py-2 px-3 font-medium">${daehangHtml}</td>
                <td class="py-2 px-3">${item.right_type || '-'}</td>
                <td class="py-2 px-3">${item.occupied_part || '-'}</td>
                <td class="py-2 px-3">${item.lease_period || '-'}</td>
                <td class="py-2 px-3">${item.deposit ? item.deposit : '미상'}</td>
                <td class="py-2 px-3">${item.rent || '-'}</td>
                <td class="py-2 px-3">${item.move_in_date || '-'}</td>
                <td class="py-2 px-3">${item.fixed_date || '-'}</td>
                <td class="py-2 px-3">${item.dividend_req_date || '-'}</td>
                <td class="py-2 px-3 text-xs text-slate-500">${item.info_source || '-'}</td>
            `;
            tenantsTbody.appendChild(tr);
        });
    }

    const specAccordion = document.getElementById('accordion-spec');
    if (!spec) {
        specAccordion.innerHTML = `<div class="text-slate-500 text-xs py-4 text-center">명세서 정보가 분석되지 않은 신건입니다.</div>`;
    } else {
        specAccordion.innerHTML = `
            <div class="space-y-4 text-xs text-slate-600">
                <div class="grid grid-cols-2 gap-4 border-b border-slate-200 pb-3 text-slate-700">
                    <div>
                        <span class="text-slate-500 block font-semibold text-xs">말소기준 최선순위 권리일</span>
                        <span class="font-bold text-slate-800 text-xs">${spec.top_priority_setting_date ? spec.top_priority_setting_date : '<span class="text-rose-600">수집 실패</span>'}</span>
                    </div>
                    <div>
                        <span class="text-slate-500 block font-semibold text-xs">명세서 작성일자</span>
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

    document.getElementById('val-appraisal-summary').textContent = b.appraisal_summary || '등록된 요항표 요약이 없습니다.';
    document.getElementById('val-detail-info').textContent = b.detail_info || '목록 상세 텍스트가 없습니다.';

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
                loadCases(false);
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
