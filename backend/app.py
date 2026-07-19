from flask import Flask, jsonify, request, send_from_directory
import os
from dotenv import load_dotenv
from service import get_filters_data, get_cases_list, get_case_detail_data

# .env 로드
load_dotenv()

app = Flask(__name__, static_folder='../frontend', static_url_path='')

@app.route('/')
def index():
    return app.send_static_file('index.html')


# CORS 헤더 수동 추가 (오프라인 환경이라 flask_cors 패키지 부재 가능성에 대한 대비)
@app.after_request
def after_request(response):
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.headers.add('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
    return response

@app.route('/api/filters', methods=['GET'])
def api_filters():
    try:
        data = get_filters_data()
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/cases', methods=['GET'])
def api_cases():
    try:
        page = int(request.args.get('page', 1))
        limit = int(request.args.get('limit', 50))
        data = get_cases_list(request.args, page, limit)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/cases/<court_name>/<case_no>/<int:item_no>', methods=['GET'])
def api_case_detail(court_name, case_no, item_no):
    try:
        data = get_case_detail_data(court_name, case_no, item_no)
        if not data:
            return jsonify({"error": "Case not found"}), 404
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# 이미지 서빙 API (Nginx를 띄우지 않았을 때의 Fallback용)
IMAGE_DIR = os.getenv("IMAGE_DIR", "d:/auction_images")
@app.route('/images/<court_name>/<year>/<filename>', methods=['GET'])
def serve_image(court_name, year, filename):
    directory = os.path.join(IMAGE_DIR, court_name, str(year))
    return send_from_directory(directory, filename)

if __name__ == '__main__':
    # 멀티스레딩 모드 활성화로 동시 요청 대응
    app.run(debug=True, host='0.0.0.0', port=8888, threaded=True)


