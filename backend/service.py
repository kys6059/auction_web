import re
import urllib.parse
from db import get_db_connection
from tenant_analyzer import calculate_assumed_deposit

def sort_uchal_key(u):
    if not u:
        return 9999
    if u == '신건':
        return 0
    m = re.search(r'\d+', u)
    if m:
        return int(m.group())
    return 9999

def mask_name(name):
    if not name or not isinstance(name, str) or len(name.strip()) < 2:
        return name
    name = name.strip()
    # 예외 처리: 마스킹하지 않고 원본 그대로 표시할 이름들
    if name in ["없음", "미상", "알수없음"] or "보증공사" in name or "주택도시" in name or "주택도*" in name or "한국토지주택공사" in name or "한국토*" in name or "토지주택공사" in name or "HUG" in name.upper() or "유동화" in name or "임차권" in name:
        return name
        
    # 주식회사, (주) 등 법인명은 앞 3글자 이후 마스킹 (예: 주식회사 카카오 -> 주식회사 카**)
    if "주식회사" in name or "(주)" in name or "은행" in name or "공사" in name:
        if len(name) > 4:
            return name[:4] + "*" * (len(name) - 4)
        return name
    
    # 일반 이름 마스킹
    if len(name) == 2:
        return name[0] + "*"
    return name[0] + "*" * (len(name) - 2) + name[-1]

def get_filters_data():
    """검색 필터에 표시할 법원, 물건유형, 시도, 시군구, 유찰횟수 목록 조회"""
    with get_db_connection() as conn:
        cursor = conn.cursor()
        
        cursor.execute("SELECT DISTINCT court_name FROM auction_basic WHERE court_name IS NOT NULL AND court_name != ''")
        courts = [row['court_name'] for row in cursor.fetchall()]
        
        cursor.execute("SELECT DISTINCT item_type FROM auction_basic WHERE item_type IS NOT NULL AND item_type != ''")
        item_types = [row['item_type'] for row in cursor.fetchall()]
        
        # 시도 정렬 순서 (서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주)
        sido_order = ["서울특별시", "부산광역시", "대구광역시", "인천광역시", "광주광역시", "대전광역시", "울산광역시", "세종특별자치시", "경기도", "강원특별자치도", "충청북도", "충청남도", "전북특별자치도", "전라남도", "경상북도", "경상남도", "제주특별자치도"]
        cursor.execute("SELECT DISTINCT addr_sido FROM auction_basic WHERE addr_sido IS NOT NULL AND addr_sido != ''")
        sidos_raw = [row['addr_sido'] for row in cursor.fetchall()]
        
        valid_sidos = set()
        for s in sidos_raw:
            if s == "강원도": s = "강원특별자치도"
            if s == "전라북도": s = "전북특별자치도"
            if s in sido_order:
                valid_sidos.add(s)
                
        sidos = sorted(list(valid_sidos), key=lambda x: sido_order.index(x))
        
        # 시도별 시군구 매핑
        cursor.execute("SELECT DISTINCT addr_sido, addr_sigungu FROM auction_basic WHERE addr_sido IS NOT NULL AND addr_sigungu IS NOT NULL")
        sigungu_map = {}
        for row in cursor.fetchall():
            sido = row['addr_sido']
            sigungu = row['addr_sigungu']
            
            if sido == "강원도": sido = "강원특별자치도"
            if sido == "전라북도": sido = "전북특별자치도"
            
            if sido not in sigungu_map:
                sigungu_map[sido] = set()
            sigungu_map[sido].add(sigungu)
            
        # set을 list로 변환
        for sido in sigungu_map:
            sigungu_map[sido] = list(sigungu_map[sido])
            
        # 수원시 등 시군구가 2단어인 경우 첫번째 단어(수원시)도 추가
        for sido, sigungu_list in sigungu_map.items():
            extra_cities = set()
            for sigungu in sigungu_list:
                parts = sigungu.split()
                if len(parts) > 1 and parts[0].endswith('시'):
                    extra_cities.add(parts[0])
            sigungu_list.extend(list(extra_cities))
            sigungu_map[sido] = sorted(list(set(sigungu_list)))
        
        cursor.execute("SELECT DISTINCT uchal_count FROM auction_basic WHERE uchal_count IS NOT NULL AND uchal_count != ''")
        uchal_counts = [row['uchal_count'] for row in cursor.fetchall()]
        
    return {
        'courts': sorted(courts),
        'item_types': sorted(item_types),
        'sidos': sidos,
        'sigungu_map': sigungu_map,
        'uchal_counts': sorted(uchal_counts, key=sort_uchal_key)
    }

def get_cases_list(filters, page=1, limit=50):
    """경매 물건 목록 및 필터링 검색"""
    court = filters.get('court')
    item_type = filters.get('item_type')
    sido = filters.get('sido')
    search = filters.get('search')
    exclude_uchals = filters.getlist('exclude_uchal') if hasattr(filters, 'getlist') else filters.get('exclude_uchal', [])
    tenant_status_filters = filters.getlist('tenant_status') if hasattr(filters, 'getlist') else filters.get('tenant_status', [])
    min_profit_pct_filter = filters.get('min_profit_pct')
    start_date = filters.get('start_date')
    end_date = filters.get('end_date')
    result_status = filters.get('result_status')
    eviction_difficulty_filter = filters.get('eviction_difficulty')
    
    query = """
        SELECT b.court_name, b.case_no, b.item_no, b.item_type, b.address_full, b.addr_sido as sido, b.addr_sigungu as sigungu, b.addr_dong as dong, b.apt_name,
               b.appraisal_value, b.min_bid_price, b.uchal_count, b.auction_date, b.status, b.created_at as last_updated,
               b.building_area, b.land_area, b.commencement_date, b.sale_price,
               a.tenant_status, a.total_assumed_deposit, a.eviction_difficulty, a.eviction_score,
               a.daehang_tenant_count, a.non_daehang_tenant_count, a.total_non_daehang_deposit, a.has_hug_waiver_applied,
               s.top_priority_setting_date
        FROM auction_basic b
        LEFT JOIN auction_tenant_analysis a
          ON b.court_name = a.court_name AND b.case_no = a.case_no AND b.item_no = a.item_no
        LEFT JOIN auction_sale_spec s
          ON b.court_name = s.court_name AND b.case_no = s.case_no AND b.item_no = s.item_no
        WHERE 1=1
    """
    params = []
    
    if court:
        query += " AND b.court_name = ?"
        params.append(court)
    if item_type:
        query += " AND b.item_type = ?"
        params.append(item_type)
    if sido:
        if sido == "강원특별자치도":
            query += " AND b.addr_sido IN ('강원특별자치도', '강원도')"
        elif sido == "전북특별자치도":
            query += " AND b.addr_sido IN ('전북특별자치도', '전라북도')"
        else:
            query += " AND b.addr_sido = ?"
            params.append(sido)
    if filters.get('sigungu'):
        # 시군구가 수원시처럼 구를 포함하는 경우 대비 (예: 수원시 권선구)
        query += " AND b.addr_sigungu LIKE ?"
        params.append(f"{filters.get('sigungu')}%")
    # if exclude_uchals:
    #     placeholders = ','.join(['?'] * len(exclude_uchals))
    #     query += f" AND b.uchal_count NOT IN ({placeholders})"
    #     params.extend(exclude_uchals)
    uchal_min = filters.get('uchal_min')
    uchal_max = filters.get('uchal_max')
    if uchal_min or uchal_max:
        # DB의 문자열 중 이상한 문자나 띄어쓰기로 인해 SQLite CAST가 실패할 수 있으므로,
        # 파이썬 정규식을 이용해 고유 문자열들을 필터링한 후 IN 조건으로 검색합니다.
        with get_db_connection() as cconn:
            c_cursor = cconn.cursor()
            c_cursor.execute("SELECT DISTINCT uchal_count FROM auction_basic WHERE uchal_count IS NOT NULL")
            all_uchals = [r['uchal_count'] for r in c_cursor.fetchall()]
            
        valid_uchal_strs = []
        for u_str in all_uchals:
            if '신건' in u_str:
                num = 0
            else:
                m = re.search(r'\d+', u_str)
                num = int(m.group()) if m else -1
                
            if num == -1: continue
            
            if uchal_min and num < int(uchal_min): continue
            if uchal_max and num > int(uchal_max): continue
            
            valid_uchal_strs.append(u_str)
            
        if valid_uchal_strs:
            placeholders = ','.join(['?'] * len(valid_uchal_strs))
            query += f" AND b.uchal_count IN ({placeholders})"
            params.extend(valid_uchal_strs)
        else:
            query += " AND 1=0"
            
    if search:
        query += " AND (b.case_no LIKE ? OR b.address_full LIKE ? OR b.apt_name LIKE ?)"
        params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])
        
    if start_date:
        query += " AND substr(b.auction_date, 1, 10) >= ?"
        params.append(start_date.replace('-', '.'))
        
    if end_date:
        query += " AND substr(b.auction_date, 1, 10) <= ?"
        params.append(end_date.replace('-', '.'))
        
    if result_status:
        if result_status == '진행':
            query += " AND (b.status IS NULL OR b.status = '' OR b.status = '진행')"
        elif result_status in ['매각', '유찰']:
            query += " AND b.status = ?"
            params.append(result_status)
            
    if tenant_status_filters:
        conditions = []
        if '대항력있음' in tenant_status_filters:
            conditions.append("(a.tenant_status = '대항력있음' AND (coalesce(a.total_assumed_deposit, 0) > 0 OR coalesce(a.has_unconfirmed_daehang, 0) = 1 OR coalesce(a.has_unknown_deposit, 0) = 1 OR coalesce(a.eviction_difficulty, 1) > 1))")
        if '대항력없음' in tenant_status_filters:
            conditions.append("(a.tenant_status = '대항력없음' OR (a.tenant_status = '대항력있음' AND coalesce(a.total_assumed_deposit, 0) = 0 AND coalesce(a.has_unconfirmed_daehang, 0) = 0 AND coalesce(a.has_unknown_deposit, 0) = 0 AND coalesce(a.eviction_difficulty, 1) = 1))")
        if '임차인없음' in tenant_status_filters:
            conditions.append("(a.tenant_status = '임차인없음' AND coalesce(a.is_analysis_failed, 0) = 0 AND s.top_priority_setting_date IS NOT NULL AND trim(s.top_priority_setting_date) != '')")
        
        if conditions:
            query += f" AND ({' OR '.join(conditions)})"
        else:
            # Fallback if somehow an invalid filter came through
            placeholders = ','.join(['?'] * len(tenant_status_filters))
            query += f" AND a.tenant_status IN ({placeholders})"
            params.extend(tenant_status_filters)
        
    if eviction_difficulty_filter:
        try:
            diff_val = int(eviction_difficulty_filter)
            query += " AND a.eviction_difficulty = ?"
            params.append(diff_val)
        except ValueError:
            pass
            
    if filters.get('appraisal_min'):
        query += " AND CAST(b.appraisal_value AS REAL) >= ?"
        params.append(int(filters.get('appraisal_min')) * 10000000)
    if filters.get('appraisal_max'):
        query += " AND CAST(b.appraisal_value AS REAL) <= ?"
        params.append(int(filters.get('appraisal_max')) * 10000000)
        
    if filters.get('min_bid_min'):
        query += " AND CAST(b.min_bid_price AS REAL) >= ?"
        params.append(int(filters.get('min_bid_min')) * 10000000)
    if filters.get('min_bid_max'):
        query += " AND CAST(b.min_bid_price AS REAL) <= ?"
        params.append(int(filters.get('min_bid_max')) * 10000000)
        
    if filters.get('hug_waiver') == 'true':
        query += " AND a.has_hug_waiver_applied = 1"
        
    if min_profit_pct_filter:
        try:
            min_pct = float(min_profit_pct_filter)
            query += """
                 AND b.appraisal_value > 0
                 AND (
                    (coalesce(a.is_analysis_failed, 0) = 1 AND -100.0 >= ?)
                    OR ((s.top_priority_setting_date IS NULL OR trim(s.top_priority_setting_date) = '') AND -100.0 >= ?)
                    OR (
                     coalesce(a.is_analysis_failed, 0) = 0 
                     AND s.top_priority_setting_date IS NOT NULL AND trim(s.top_priority_setting_date) != ''
                     AND coalesce(a.has_unknown_deposit, 0) = 0 
                     AND ((CAST(b.appraisal_value AS REAL) - COALESCE(a.total_assumed_deposit, 0) - CAST(b.min_bid_price AS REAL)) / CAST(b.appraisal_value AS REAL) * 100.0) >= ?
                    )
                 )
            """
            params.extend([min_pct, min_pct, min_pct])
        except ValueError:
            pass
            
    query += " ORDER BY b.auction_date ASC"
    
    with get_db_connection() as conn:
        cursor = conn.cursor()
        cursor.execute(query, params)
        cases = []
        for row in cursor.fetchall():
            d = dict(row)
            t_status = d.get('tenant_status')
            top_date = d.get('top_priority_setting_date')
            d['is_collection_failed'] = 1 if ((t_status == '임차인없음' or not t_status) and (top_date is None or str(top_date).strip() == '')) else 0
            cases.append(d)
    
    total_count = len(cases)
    start_idx = (page - 1) * limit
    end_idx = start_idx + limit
    paged_cases = cases[start_idx:end_idx]
    
    return {
        "cases": paged_cases,
        "total_count": total_count,
        "page": page,
        "limit": limit,
        "has_more": end_idx < total_count
    }

def extract_parties(detail_info, item_note=""):
    owner = "미상"
    debtor = "미상"
    creditor = "미상"
    
    combined = (detail_info or "") + " " + (item_note or "")
    combined_clean = combined.replace(" ", "").replace("\n", "").replace("\r", "")
    
    # 1. 소유자 매칭
    owner_match = re.search(r'소유자(?::|\s*|은)\s*([^\s,;()]+)', combined)
    if owner_match:
        owner = owner_match.group(1).strip()
    else:
        owner_match_c = re.search(r'소유자([^\s,;()]+)', combined_clean)
        if owner_match_c:
            owner = owner_match_c.group(1).strip()
            
    # 2. 채무자 매칭
    debtor_match = re.search(r'채무자(?::|\s*|는)\s*([^\s,;()]+)', combined)
    if debtor_match:
        debtor = debtor_match.group(1).strip()
    else:
        debtor_match_c = re.search(r'채무자([^\s,;()]+)', combined_clean)
        if debtor_match_c:
            debtor = debtor_match_c.group(1).strip()

    # 3. 채권자 매칭
    creditor_match = re.search(r'채권자(?::|\s*|는)\s*([^\s,;()]+)', combined)
    if creditor_match:
        creditor = creditor_match.group(1).strip()
    else:
        creditor_match_c = re.search(r'채권자([^\s,;()]+)', combined_clean)
        if creditor_match_c:
            creditor = creditor_match_c.group(1).strip()
            
    # 소유자겸채무자 통합 예외 처리
    if "소유자겸채무자" in combined_clean or "소유자및채무자" in combined_clean:
        match_both = re.search(r'(?:소유자겸채무자|소유자및채무자)(?::|\s*)\s*([^\s,;()]+)', combined)
        if match_both:
            owner = match_both.group(1).strip()
            debtor = match_both.group(1).strip()
            
    return owner, debtor, creditor

def get_case_detail_data(court_name, case_no, item_no):
    """특정 경매 물건의 상세 데이터 및 권리분석 결과 조회"""
    court_name_dec = urllib.parse.unquote(court_name)
    case_no_dec = urllib.parse.unquote(case_no)
    
    with get_db_connection() as conn:
        cursor = conn.cursor()
        
        # 기본 정보 조회
        cursor.execute("""
            SELECT b.*, 
                   a.tenant_status, a.daehang_tenant_count, a.total_daehang_deposit, a.total_dividend_received, a.total_assumed_deposit,
                   a.non_daehang_tenant_count, a.total_non_daehang_deposit, a.eviction_score, a.eviction_difficulty,
                   a.has_invalid_dividend_demand, a.has_unknown_deposit, a.has_unconfirmed_daehang, a.has_sham_tenant_warning, a.has_hug_waiver_applied
            FROM auction_basic b
            LEFT JOIN auction_tenant_analysis a
              ON b.court_name = a.court_name AND b.case_no = a.case_no AND b.item_no = a.item_no
            WHERE b.court_name = ? AND b.case_no = ? AND b.item_no = ?
        """, (court_name_dec, case_no_dec, item_no))
        basic_row = cursor.fetchone()
        
        if not basic_row:
            return None
            
        basic_info = dict(basic_row)
        
        # 소유자, 채무자, 채권자 파싱 후 바인딩
        owner, debtor, creditor = extract_parties(basic_info.get('detail_info'), basic_info.get('item_note'))
        basic_info['owner'] = owner
        basic_info['debtor'] = debtor
        basic_info['creditor'] = creditor

        
        # 기일 내역 조회 (매각결정기일은 제외)
        cursor.execute("SELECT * FROM auction_history WHERE court_name = ? AND case_no = ? AND item_no = ? AND date_type != '매각결정기일' ORDER BY auction_date ASC", 
                       (basic_info['court_name'], basic_info['case_no'], basic_info['item_no']))
        history = [dict(row) for row in cursor.fetchall()]
        
        # 임차인 정보 조회
        cursor.execute("SELECT * FROM auction_tenant WHERE court_name = ? AND case_no = ? AND item_no = ? ORDER BY id ASC", 
                       (basic_info['court_name'], basic_info['case_no'], basic_info['item_no']))
        tenants = [dict(row) for row in cursor.fetchall()]
        
        # 매각물건명세서 조회
        cursor.execute("SELECT * FROM auction_sale_spec WHERE court_name = ? AND case_no = ? AND item_no = ?", 
                       (basic_info['court_name'], basic_info['case_no'], basic_info['item_no']))
        spec_row = cursor.fetchone()
        sale_spec = dict(spec_row) if spec_row else None
        
    # 권리분석 재계산 실행
    fin, groups = calculate_assumed_deposit(tenants, basic_info, sale_spec)
    
    fin_sale = None
    if basic_info.get('status') == '매각' and basic_info.get('sale_price') and float(basic_info['sale_price']) > 0:
        basic_info_sale = basic_info.copy()
        basic_info_sale['min_bid_price'] = basic_info['sale_price']
        fin_sale, _ = calculate_assumed_deposit(tenants, basic_info_sale, sale_spec)
        
    # 이름 마스킹 맵
    mask_map = {}
    for t in tenants:
        if 'tenant_name' in t and t['tenant_name']:
            orig = t['tenant_name'].strip()
            if len(orig) >= 2:
                masked = mask_name(orig)
                if orig != masked:
                    mask_map[orig] = masked
                    
    # 마스킹 대입
    for t in tenants:
        if 'tenant_name' in t and t['tenant_name']:
            t['tenant_name'] = mask_map.get(t['tenant_name'].strip(), t['tenant_name'])
            
    for g in groups:
        if 'name' in g and g['name']:
            g['name'] = mask_map.get(g['name'].strip(), g['name'])
            
    # 비고 란 등도 치환
    if mask_map:
        for k, v in basic_info.items():
            if isinstance(v, str):
                for orig, masked in mask_map.items():
                    v = v.replace(orig, masked)
                basic_info[k] = v
                
        if sale_spec:
            for k, v in sale_spec.items():
                if isinstance(v, str):
                    for orig, masked in mask_map.items():
                        v = v.replace(orig, masked)
                    sale_spec[k] = v
                    
    return {
        "basic": basic_info,
        "history": history,
        "tenants": tenants,
        "sale_spec": sale_spec,
        "daehang_groups": groups,
        "total_daehang_deposit": fin['total_daehang_deposit'],
        "total_dividend_received": fin['total_dividend_received'],
        "total_assumed_deposit": fin['total_assumed_deposit'],
        "has_invalid_dividend_demand": fin.get('has_invalid_dividend_demand', False),
        "has_unknown_deposit": fin.get('has_unknown_deposit', False),
        "has_unconfirmed_daehang": fin.get('has_unconfirmed_daehang', False),
        "has_sham_tenant_family_warning": fin.get('has_sham_tenant_family_warning', False),
        "has_hug_waiver_applied": fin.get('has_hug_waiver_applied', False),
        "is_analysis_failed": fin.get('is_analysis_failed', False),
        "is_collection_failed": True if ((fin.get('tenant_status') == '임차인없음' or not fin.get('tenant_status')) and (not sale_spec or not sale_spec.get('top_priority_setting_date') or str(sale_spec.get('top_priority_setting_date')).strip() == '')) else False,
        "fin_sale": fin_sale
    }
