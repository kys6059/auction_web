import sqlite3
import os
from contextlib import contextmanager
from dotenv import load_dotenv

# .env 로드
load_dotenv()

# DB 파일 경로
DB_FILE = os.getenv("DATABASE_URL", "c:/c_d_project/auction_data_v3.db")
if DB_FILE.startswith("sqlite:///"):
    # sqlalchemy 스타일의 URL 파싱
    DB_FILE = DB_FILE.replace("sqlite:///", "")
DB_FILE = os.path.abspath(DB_FILE)


@contextmanager
def get_db_connection():
    """
    SQLite 데이터베이스 커넥션을 생성하고 컨텍스트 매니저로 반환합니다.
    동시성 개선을 위한 WAL(Write-Ahead Logging) 모드 및 busy_timeout 설정을 연결 시마다 적용합니다.
    """
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    
    try:
        # WAL 모드 활성화 및 타임아웃 5초 설정
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA busy_timeout=5000;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        yield conn
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.close()
