import re

def parse_deposit(t):
    if isinstance(t, str):
        deposit_str = t
        fixed_date_str = ""
    else:
        deposit_str = str(t.get('deposit', ''))
        fixed_date_str = str(t.get('fixed_date', ''))
        
    if not deposit_str:
        return 0

    # 줄바꿈 및 띄어쓰기 제거 (테이블 내에서 금액 중간에 줄바꿈이나 공백이 일어나는 경우 방지)
    deposit_str = deposit_str.replace('\n', '').replace('\r', '').replace(' ', '')

    # 0. 한글 금액 (억, 만 등) 사전 변환 (예: 2억8천만원 -> 280000000)
    def replace_korean_money(m):
        chunk = m.group(0).replace(',', '').replace(' ', '').replace('원', '')
        total = 0
        import re
        match_eok = re.search(r'(\d+)억', chunk)
        if match_eok:
            total += int(match_eok.group(1)) * 100000000
            chunk = chunk.replace(match_eok.group(0), '')
        chunk = chunk.replace('천', '000').replace('백', '00').replace('십', '0')
        match_man = re.search(r'(\d+)만', chunk)
        if match_man:
            total += int(match_man.group(1)) * 10000
            chunk = chunk.replace(match_man.group(0), '')
        digits = re.sub(r'\D', '', chunk)
        if digits:
            total += int(digits)
        return str(total)

    # 패턴: 숫자와 단위(억,만,천,백,십)가 섞여 있고 억이나 만이 포함된 덩어리
    # 예: 2억8천만원, 1억 5,000만, 5천만원 등
    pattern_ko = r'[\d,\s]+(?:억|만|천|백|십)[\d,\s억만천백십]*'
    deposit_str = re.sub(pattern_ko, replace_korean_money, deposit_str)

    # 1. 금액만 정확히 추출 (예: "1,000,000" 또는 "1000000", "1차", "2차"의 1, 2 제외)
    # 파이썬에서 한글('원')은 \b의 단어 경계로 인식되지 않으므로, (?<!\d)와 (?!\d)를 사용합니다.
    matches = re.findall(r'(?<!\d)(?:\d{1,3}(?:,\d{3})+|\d{4,})(?!\d)', deposit_str)
    amounts = [int(m.replace(',', '')) for m in matches]
    
    if not amounts:
        # 콤마 없는 적은 금액 대비 Fallback
        nums = re.sub(r'[^0-9]', '', deposit_str)
        return int(nums) if nums else 0
        
    if len(amounts) == 1:
        return amounts[0]
        
    # 다중 금액이 있는 경우 (1차, 2차 등)
    max_amt = max(amounts)
    
    # 2. 이미 합산된 금액인지 확인 (나머지 합 == 최대값)
    amounts_copy = list(amounts)
    amounts_copy.remove(max_amt)
    if sum(amounts_copy) == max_amt:
        return max_amt
        
    # 3. '증액' 키워드 로직
    full_text = deposit_str + " " + fixed_date_str
    if '증액' in full_text:
        total = amounts[0]
        for i in range(1, len(amounts)):
            if amounts[i] <= amounts[i-1]:
                total += amounts[i]  # 뒤의 금액이 작거나 같으면 증액분으로 보고 합산
            else:
                total = amounts[i]   # 뒤의 금액이 더 크면 이미 합산된 총액으로 갱신
        return max(max_amt, total)
        
    # 증액 키워드가 없으면 기본적으로 큰 금액 채택
    return max_amt

def extract_date_num(date_str):
    if not date_str: return None
    match = re.search(r'(\d{4})[-.]\s*(\d{1,2})[-.]\s*(\d{1,2})', str(date_str))
    if match:
        y = match.group(1)
        m = match.group(2).zfill(2)
        d = match.group(3).zfill(2)
        return int(f"{y}{m}{d}")
    return None

def calculate_assumed_deposit(tenants, basic_info=None, sale_spec=None):
    # 0. 공공기관 및 임차권등기권자 이름 원복 (전처리)
    for t in tenants:
        t_name_raw = str(t.get('tenant_name', '')).strip()
        t_name_no_space = t_name_raw.replace(" ", "")
        
        if t_name_no_space.startswith('주택도시보증') or (t_name_no_space.startswith('주택도') and '*' in t_name_no_space):
            t['tenant_name'] = '주택도시보증공사'
        elif t_name_no_space.startswith('한국토지주택') or (t_name_no_space.startswith('한국토') and '*' in t_name_no_space):
            t['tenant_name'] = '한국토지주택공사'
        elif t_name_no_space.startswith('임차권') or (t_name_no_space.startswith('임') and '*' in t_name_no_space and len(t_name_no_space) >= 5):
            t['tenant_name'] = '임차권등기권자'

    if not tenants:
        return {
            'total_daehang_deposit': 0,
            'total_dividend_received': 0,
            'total_assumed_deposit': 0,
            'daehang_tenant_count': 0,
            'non_daehang_tenant_count': 0,
            'total_non_daehang_deposit': 0,
            'eviction_score': 0,
            'eviction_difficulty': 0,
            'has_invalid_dividend_demand': False,
            'has_unknown_deposit': False,
            'has_sham_tenant_family_warning': False,
            'has_unconfirmed_daehang': False,
            'has_hug_waiver_applied': False,
            'is_analysis_failed': 1 if (not sale_spec and not basic_info) else 0
        }, []
        
    # 단일 호실 물건 여부 판단 (아파트, 다세대, 빌라, 오피스텔 등)
    item_type = basic_info.get('item_type', '') if basic_info else ''
    is_single_unit = any(k in item_type for k in ['아파트', '다세대', '빌라', '오피스텔', '도시형'])

    # 1. 최선순위설정일 (말소기준권리) 계산
    top_priority_num = None
    if sale_spec and sale_spec.get('top_priority_setting_date'):
        top_priority_num = extract_date_num(sale_spec['top_priority_setting_date'])
        
    if not top_priority_num and basic_info and basic_info.get('commencement_date'):
        top_priority_num = extract_date_num(basic_info['commencement_date'])

    # 1.5. 각 임차인의 대항력 동적 판별 및 세팅
    for t in tenants:
        if t.get('tenant_name') == '없음':
            t['daehangryeok'] = '없음'
            continue
        
        # 만약 이미 daehangryeok 필드가 있고 값이 유효하다면 덮어쓰지 않음
        if t.get('daehangryeok') in ['있음', '없음']:
            continue
            
        move_in_num = extract_date_num(t.get('move_in_date'))
        move_in_str = str(t.get('move_in_date', '')).strip()
        
        info_source = str(t.get('info_source', '')).strip().replace(" ", "")
        lease_period = str(t.get('lease_period', '')).strip()
        
        if not move_in_num or move_in_str in ['미상', '-', '']:
            t['daehangryeok'] = '확인불가'
            
            # 전입일자는 없지만 등기부/권리신고 상 임대차 기간이 있는 경우 시작일 기준으로 판별
            if ('등기사항전부증명서' in info_source or '등기사항전부' in info_source or '권리신고' in info_source) and lease_period:
                lease_start_match = re.search(r'(\d{4}[-.]\s*\d{1,2}[-.]\s*\d{1,2})', lease_period)
                if lease_start_match:
                    lease_start_num = extract_date_num(lease_start_match.group(1))
                    if lease_start_num and top_priority_num:
                        if lease_start_num < top_priority_num:
                            t['daehangryeok'] = '있음'
                        else:
                            t['daehangryeok'] = '없음(후순위)'
                            
        elif top_priority_num:
            if move_in_num < top_priority_num:
                t['daehangryeok'] = '있음'
            else:
                t['daehangryeok'] = '없음(후순위)'
        else:
            t['daehangryeok'] = '확인불가'

    # 2. 대위변제 임차인 추출
    subrogated_names = []
    has_hug_waiver = False
    
    full_remark = ""
    if sale_spec:
        full_remark += str(sale_spec.get('main_remark', '')) + " "
        full_remark += str(sale_spec.get('remark2', '')) + " "
        
    clean_remark = re.sub(r'\s+', '', full_remark) if full_remark.strip() else ""
    
    if clean_remark:
        if ('주택도시보증공사' in clean_remark or 'hug' in clean_remark.lower()) and any(kw in clean_remark for kw in ['대위변제', '양수인', '승계인', '양도', '승계']):
            # 파이썬 정규식 처리
            matches = re.finditer(r'임차(?:인|권자)(.+?)의', clean_remark)
            for m in matches:
                if m.group(1) and m.group(1) not in subrogated_names:
                    subrogated_names.append(m.group(1))
                    
        # 채권포기 확약서 확인 (HUG, 유동화전문회사 등 양수인의 대항력 포기 확약)
        waiver_keywords = ['대항력포기확약', '포기하고임차권등기를말소', '잔존임대차보증금반환청구권을포기', '우선변제권만주장']
        if any(kw in clean_remark for kw in waiver_keywords):
            has_hug_waiver = True
        elif ('주택도시보증공사' in clean_remark or 'hug' in clean_remark.lower()) and ('포기하고' in clean_remark or '말소에동의' in clean_remark or '확약서를제출' in clean_remark):
            has_hug_waiver = True
            
        # "임차보증금반환채권 양수인으로서" 포기 조건 등 (위에서 이미 추출했으므로 보완용)
        if ('주택도시보증공사' in clean_remark or 'hug' in clean_remark.lower()) and any(kw in clean_remark for kw in ['대위변제', '양수인', '승계인', '양도', '승계']):
            matches = re.finditer(r'임차(?:인|권자)(.+?)의', clean_remark)
            for m in matches:
                if m.group(1) and m.group(1) not in subrogated_names:
                    subrogated_names.append(m.group(1))

    # 2.8. 임차인 정보가 없는 경우 소멸되지 않는 권리에서 임차권등기 정보 추출
    valid_tenants_exist = any(str(t.get('tenant_name', '')).strip() and str(t.get('tenant_name', '')).strip() != '없음' for t in tenants)
    if not valid_tenants_exist and sale_spec and sale_spec.get('unextinguished_rights'):
        unext = sale_spec['unextinguished_rights']
        if unext and isinstance(unext, str) and '임차권등기' in unext:
            deposit_match = re.search(r'보증금\s*([0-9,]+)\s*원', unext)
            move_in_match = re.search(r'전입일자\s*([0-9]{4}\.[0-9]{1,2}\.[0-9]{1,2})', unext)
            fixed_match = re.search(r'확정일자\s*([0-9]{4}\.[0-9]{1,2}\.[0-9]{1,2})', unext)
            
            if deposit_match and move_in_match:
                # "배당" 이라는 단어가 있으면 배당요구를 한 것으로(또는 배당받을 권리가 있는 것으로) 간주
                is_dividend_requested = '배당' in unext
                
                # 가상 임차인 생성
                tenants.append({
                    'tenant_name': '임차권등기권자(추정)',
                    'occupied_part': '전부(추정)',
                    'info_source': '매각물건명세서(가상)',
                    'deposit': deposit_match.group(1),
                    'move_in_date': move_in_match.group(1),
                    'fixed_date': fixed_match.group(1) if fixed_match else '',
                    'dividend_req_date': move_in_match.group(1) if is_dividend_requested else '', 
                    'daehangryeok': '있음'
                })

    has_no_tenant_record = any(t.get('tenant_name') == '없음' for t in tenants)

    # 3. 중복 임차인 병합 (대항력 유무 관계없이 전체 대상 우선 병합)
    merged_groups = []
    for t in tenants:
        if t.get('tenant_name') == '없음':
            continue
            
        t_deposit = parse_deposit(t)
        t_name = str(t.get('tenant_name', '')).strip()
        t_part = str(t.get('occupied_part', '')).strip()
        
        matched_group = None
        for group in merged_groups:
            is_same_name = any(t_name and str(r.get('tenant_name', '')).strip() == t_name for r in group['records'])
            
            clean_tpart = t_part.replace(' ', '').replace('\n', '')
            clean_gpart = group['part'].replace(' ', '').replace('\n', '')
            is_same_deposit_part = bool(t_deposit > 0 and t_deposit == group['deposit'] and clean_tpart and clean_tpart == clean_gpart)
            
            clean_tname = t_name.replace(' ', '')
            is_name_included = False
            if len(clean_tname) >= 2:
                for r in group['records']:
                    clean_rname = str(r.get('tenant_name', '')).strip().replace(' ', '')
                    if len(clean_rname) >= 2 and (clean_tname in clean_rname or clean_rname in clean_tname):
                        is_name_included = True
                        break

            is_assignee_match = False
            if is_name_included and t_deposit > 0 and t_deposit == group['deposit']:
                is_assignee_match = True
            
            # 대위변제 병합 처리
            is_subrogated_match = False
            if t_deposit > 0 and t_deposit == group['deposit']:
                is_t_hug = '주택도시보증공사' in clean_tname or clean_tname.startswith('주택도') or 'hug' in clean_tname.lower() or '유동화' in clean_tname
                is_g_hug = any('주택도시보증공사' in str(r.get('tenant_name', '')).replace(' ', '') or str(r.get('tenant_name', '')).replace(' ', '').startswith('주택도') or 'hug' in str(r.get('tenant_name', '')).replace(' ', '').lower() or '유동화' in str(r.get('tenant_name', '')).replace(' ', '') for r in group['records'])
                
                if is_t_hug and not is_g_hug:
                    if any(str(r.get('tenant_name', '')) in subrogated_names or str(r.get('tenant_name', '')).replace(' ', '') in clean_remark or str(r.get('tenant_name', '')).replace(' ', '').replace('*', '') in clean_remark.replace('*', '') for r in group['records']):
                        is_subrogated_match = True
                elif is_g_hug and not is_t_hug:
                    if t_name in subrogated_names or clean_tname in clean_remark or clean_tname.replace('*', '') in clean_remark.replace('*', ''):
                        is_subrogated_match = True
                    
            # 가족/세대원 병합 처리 (상단에서 이미 main_remark와 remark2를 합쳐 clean_remark로 만들어 두었으므로 이를 그대로 활용)
            is_family_match = False
            if t_deposit == 0 or group['deposit'] == 0:
                if clean_remark:
                    if clean_tname in clean_remark and any(str(r.get('tenant_name', '')).strip().replace(' ', '') in clean_remark for r in group['records']):
                        family_keywords = ['자녀', '배우자', '처', '남편', '가족', '세대원', '모', '부', '동거인', '세대합가']
                        for kw in family_keywords:
                            if kw in clean_remark:
                                is_family_match = True
                                break
                    
            # 공공임대(LH 등) 전세임대차 병합 처리
            is_lh_match = False
            t_move_in = extract_date_num(t.get('move_in_date'))
            g_move_in = extract_date_num(group['records'][0].get('move_in_date'))
            if t_move_in and g_move_in and t_move_in == g_move_in:
                public_corps = ['한국토지주택공사', '서울주택도시공사', '경기주택도시공사', 'sh공사', 'gh공사']
                is_t_public = any(c in clean_tname.lower() for c in public_corps)
                is_g_public = any(c in str(r.get('tenant_name', '')).replace(' ', '').lower() for r in group['records'] for c in public_corps)
                if is_t_public or is_g_public:
                    is_lh_match = True

            # 공공기관/보증기관(HUG, LH, SH 등) 전입일 및 보증금 일치 병합 처리
            is_institution_match = False
            if is_single_unit and t_deposit > 0 and t_deposit == group['deposit']:
                if t_move_in and g_move_in and t_move_in == g_move_in:
                    inst_keywords = ['주택도시보증공사', '한국토지주택공사', '서울주택도시공사', '경기주택도시공사', 'sh공사', 'gh공사', 'hug', '유동화']
                    is_t_inst = any(k in clean_tname.lower() for k in inst_keywords)
                    is_g_inst = any(k in str(r.get('tenant_name', '')).replace(' ', '').lower() for r in group['records'] for k in inst_keywords)
                    if is_t_inst != is_g_inst:  # 한쪽은 보증 기관이고 다른 한쪽은 일반 개인인 경우
                        is_institution_match = True
                    
            if is_same_name or is_same_deposit_part or is_assignee_match or is_subrogated_match or is_family_match or is_lh_match or is_institution_match:
                matched_group = group
                break
                
        if matched_group:
            if t_deposit > matched_group['deposit']:
                matched_group['deposit'] = t_deposit
            if t_part and not matched_group['part']:
                matched_group['part'] = t_part
            matched_group['records'].append(t)
        else:
            merged_groups.append({
                'name': t_name,
                'deposit': t_deposit,
                'part': t_part,
                'records': [t]
            })

    # 4. 세대원 / 동거인 / 무상점유 무시 여부 판정 (전체 병합 그룹 대상 일괄 판정)
    has_sham_tenant_family_warning = False
    has_unknown_deposit = False
    
    for group in merged_groups:
        group['should_ignore_as_roommate'] = False
        group['is_owner_family'] = False
        
        if group['deposit'] == 0:
            # 4.1. 채무자/소유자 가족 여부 확인
            if sale_spec and sale_spec.get('main_remark'):
                clean_remark_family = sale_spec['main_remark'].replace(' ', '').replace('\n', '')
                clean_gname = group['name'].replace(' ', '')
                if clean_gname in clean_remark_family and ('채무자' in clean_remark_family or '소유자' in clean_remark_family):
                    pattern = r'(채무자|소유자).{0,20}(배우자|자녀|처|남편|가족|모|부|며느리|사위|동거인|세대원)'
                    if re.search(pattern, clean_remark_family):
                        group['is_owner_family'] = True
                        has_sham_tenant_family_warning = True
                        
            # 4.2. 확실한 보증금 임차인이 동일 호실에 존재하고, 이 그룹은 오직 '현황조사'에서만 발견된 경우(동거 세대원/미퇴거자) 무시
            is_only_hyanghwang = all('현황조사' in str(rec.get('info_source', '')) for rec in group['records'])
            if is_only_hyanghwang:
                for b_group in merged_groups:
                    if b_group != group and b_group['deposit'] > 0:
                        if is_single_unit:
                            a_part = str(group.get('part', '')).replace(' ', '')
                            b_part = str(b_group.get('part', '')).replace(' ', '')
                            if (not a_part) or (not b_part) or (a_part == b_part) or ('전부' in b_part):
                                group['should_ignore_as_roommate'] = True
                                break
                        else:
                            if '전부' in str(b_group.get('part', '')):
                                a_part = str(group.get('part', '')).replace(' ', '')
                                b_part = str(b_group.get('part', '')).replace(' ', '').replace('전부', '')
                                if a_part and b_part and b_part in a_part:
                                    group['should_ignore_as_roommate'] = True
                                    break
                                    
            if not group['is_owner_family'] and not group['should_ignore_as_roommate']:
                has_unknown_deposit = True

    # 4.3. 실질 명도 대상 병합 그룹 분류 (대항력 유무 분류)
    groups = []  # 대항력 있는 그룹 (기존 'groups' 변수명 매핑으로 하위 호환)
    non_daehang_groups = []  # 대항력 없는 그룹
    
    for group in merged_groups:
        if group.get('should_ignore_as_roommate'):
            continue
            
        is_group_daehang = False
        is_group_unconfirmed = False
        
        for r in group['records']:
            daehang_attr = str(r.get('daehangryeok', ''))
            move_in_num = extract_date_num(r.get('move_in_date'))
            move_in_str = str(r.get('move_in_date', '')).replace(' ', '')
            
            is_record_daehang = False
            is_record_unconfirmed = False
            
            if move_in_str == '미전입':
                is_record_daehang = False
            elif '있음' in daehang_attr:
                is_record_daehang = True
            elif '없음' in daehang_attr:
                is_record_daehang = False
            elif top_priority_num and move_in_num:
                if move_in_num < top_priority_num:
                    is_record_daehang = True
            else:
                is_record_daehang = True
                is_record_unconfirmed = True
                
            if is_record_daehang:
                is_group_daehang = True
                if is_record_unconfirmed:
                    is_group_unconfirmed = True
                    
        group['is_unconfirmed_daehang'] = is_group_unconfirmed
        
        if is_group_daehang:
            groups.append(group)
        else:
            non_daehang_groups.append(group)

    # 5. 대항력 없는 임차인 통계 계산 (병합 및 무상 무시가 완료된 그룹 기준으로 집계)
    non_daehang_tenant_count = len(non_daehang_groups)
    total_non_daehang_deposit = sum(g['deposit'] for g in non_daehang_groups)

    financials = {
        'total_daehang_deposit': 0,
        'total_dividend_received': 0,
        'total_assumed_deposit': 0,
        'has_invalid_dividend_demand': False,
        'has_unknown_deposit': False,
        'has_sham_tenant_family_warning': False,
        'has_unconfirmed_daehang': False,
        'has_hug_waiver_applied': False
    }

    # 대항력 확인불가 임차인 판별
    has_unconfirmed_daehang = False
    for group in groups:
        if not group.get('is_owner_family') and not group.get('should_ignore_as_roommate'):
            if all(rec.get('is_unconfirmed_daehang', False) for rec in group['records']):
                has_unconfirmed_daehang = True
            
    financials['has_unknown_deposit'] = has_unknown_deposit
    financials['has_sham_tenant_family_warning'] = has_sham_tenant_family_warning
    financials['has_unconfirmed_daehang'] = has_unconfirmed_daehang

    # 5. 배당 및 최종 인수금액 계산
    dividend_pool = 0
    dividend_demand_deadline = None
    if basic_info:
        appraisal_value = basic_info.get('appraisal_value') or 0
        min_bid_price = basic_info.get('min_bid_price') or 0
        try:
            appraisal_value = float(appraisal_value)
            min_bid_price = float(min_bid_price)
        except ValueError:
            appraisal_value = 0
            min_bid_price = 0
            
        # 사전 공제액(P): 경매비용 2% + 당해세 2% = 4%
        prior_deductions = appraisal_value * 0.04
        dividend_pool = max(0, min_bid_price - prior_deductions)
        
        dividend_demand_deadline = extract_date_num(basic_info.get('dividend_demand_date'))

    # 5.2. 각 임차인 그룹별 배당 및 인수금액 산정
    for g in groups:
        deposit = g['deposit']
        financials['total_daehang_deposit'] += deposit
        
        # 정상적인 배당요구 여부 검사
        is_valid_demand = False
        if dividend_demand_deadline:
            for rec in g['records']:
                req_date_str = rec.get('dividend_req_date')
                if req_date_str and str(req_date_str).strip():
                    req_date = extract_date_num(req_date_str)
                    if req_date and req_date <= dividend_demand_deadline:
                        is_valid_demand = True
                        break
        
        # HUG(또는 승계인) 포기확약 여부 검사
        is_hug_waiver_applied = False
        if has_hug_waiver:
            clean_gname = g['name'].replace(' ', '')
            if '주택도시보증공사' in clean_gname or clean_gname.startswith('주택도') or 'hug' in clean_gname.lower() or '유동화전문유한회사' in clean_gname:
                is_hug_waiver_applied = True
            elif len(clean_gname) >= 2 and clean_gname in clean_remark:
                is_hug_waiver_applied = True
            elif g['name'] in subrogated_names:
                is_hug_waiver_applied = True
            elif deposit > 0:
                is_hug_waiver_applied = True
                
        if is_hug_waiver_applied:
            financials['has_hug_waiver_applied'] = True

        if is_valid_demand:
            dividend_received = min(deposit, dividend_pool)
            dividend_pool -= dividend_received
            assumed = deposit - dividend_received
            if is_hug_waiver_applied:
                assumed = 0
            financials['total_dividend_received'] += dividend_received
            financials['total_assumed_deposit'] += assumed
        else:
            assumed = deposit
            if is_hug_waiver_applied:
                assumed = 0
            financials['total_assumed_deposit'] += assumed
            if deposit > 0 and not is_hug_waiver_applied:
                financials['has_invalid_dividend_demand'] = True

    # 6. 대항력 없는 임차인 통계 및 명도 난이도 계산 추가
    financials['daehang_tenant_count'] = len(groups)
    financials['non_daehang_tenant_count'] = non_daehang_tenant_count
    financials['total_non_daehang_deposit'] = total_non_daehang_deposit
    
    # 명도 난이도 산정
    appraisal_value = 0
    if basic_info and basic_info.get('appraisal_value'):
        try:
            appraisal_value = float(basic_info['appraisal_value'])
        except ValueError:
            appraisal_value = 0
            
    # 요소 A: 보증금 손실 비율 계산 (대항력 없는 임차인의 보증금 손실을 기준으로 함)
    loss_ratio = 0.0
    if appraisal_value > 0:
        loss_ratio = (total_non_daehang_deposit / appraisal_value) * 100.0
        
    ratio_score = 0
    if loss_ratio > 70:
        ratio_score = 4
    elif loss_ratio > 40:
        ratio_score = 3
    elif loss_ratio > 10:
        ratio_score = 2
    elif loss_ratio > 0:
        ratio_score = 1
        
    # 요소 B: 임차인 수 점수
    count_score = 0
    if non_daehang_tenant_count >= 3:
        count_score = 3
    elif non_daehang_tenant_count == 2:
        count_score = 2
    elif non_daehang_tenant_count == 1:
        count_score = 1
        
    # 요소 C: 비주거용(상업용/상가/공장 등) 물건 명도 가산점
    item_type = basic_info.get('item_type', '') if basic_info else ''
    is_residential = any(k in item_type for k in ['아파트', '다세대', '빌라', '오피스텔', '도시형', '주택', '단독', '다가구', '원룸'])
    commercial_score = 0
    if not is_residential and non_daehang_tenant_count > 0:
        commercial_score = 1
        
    # 요소 D: 고액 월세 임차인 명도 가산점
    def parse_rent(val):
        if not val:
            return 0
        cleaned = re.sub(r'[^\d]', '', str(val))
        return int(cleaned) if cleaned else 0

    max_rent = 0
    for t in tenants:
        if t.get('tenant_name') == '없음':
            continue
        daehang = str(t.get('daehangryeok', ''))
        move_in_num = extract_date_num(t.get('move_in_date'))
        is_daehang_t = False
        if '있음' in daehang:
            is_daehang_t = True
        elif top_priority_num and move_in_num and move_in_num < top_priority_num:
            is_daehang_t = True
            
        if not is_daehang_t:
            r_val = parse_rent(t.get('rent'))
            if r_val > max_rent:
                max_rent = r_val
                
    rent_score = 0
    if max_rent >= 3000000:
        rent_score = 2
    elif max_rent >= 1500000:
        rent_score = 1
        
    eviction_score = ratio_score + count_score + commercial_score + rent_score
    
    # 5단계 매핑
    eviction_difficulty = 1
    if eviction_score >= 6:
        eviction_difficulty = 5
    elif eviction_score == 5:
        eviction_difficulty = 4
    elif eviction_score >= 3:
        eviction_difficulty = 3
    elif eviction_score >= 1:
        eviction_difficulty = 2
        
    # 임차인이 '없음'으로 기록된 경우(채무자/소유자 점유 물건)
    # 명도 인도명령 신청 등 법적 절차는 단순하나 파산 소유자의 저항 리스크가 있으므로
    # 매우 쉬움(1단계) 대신 최소 '쉬움(2단계)'으로 상향 보수 책정합니다.
    if eviction_difficulty == 1 and has_no_tenant_record:
        eviction_difficulty = 2

    # HUG의 잔존채권 포기(대항력 포기 확약)가 적용된 경우,
    # 공기업인 HUG 또는 HUG로부터 이미 대위변제받고 퇴거한 개인이 명도 대상이므로
    # 명도 저항이 사실상 존재하지 않습니다. 따라서 난이도를 1단계(매우 쉬움)로 강제 지정합니다.
    if financials.get('has_hug_waiver_applied'):
        eviction_difficulty = 1
        
    financials['eviction_score'] = eviction_score
    financials['eviction_difficulty'] = eviction_difficulty
    financials['is_analysis_failed'] = 1 if (not sale_spec and not tenants and not basic_info) else 0

    return financials, groups
