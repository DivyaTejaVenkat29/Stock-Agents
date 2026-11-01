"""Database Connection, Pooling & Multi-Engine Management (MySQL & SQLite)."""

import contextlib
import logging
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from trading_agents.config import CONFIG, DATABASE_PATH
from trading_agents.database.models import Base

logger = logging.getLogger("trading_agents.database")

engine = None
SessionLocal = None


def get_engine():
    """Create or return the active SQLAlchemy engine with automatic MySQL / SQLite fallback."""
    global engine, SessionLocal
    if engine is not None:
        return engine

    if CONFIG.db_type == "mysql":
        try:
            # 1. Pre-create MySQL database if it doesn't exist
            _ensure_mysql_database_exists()

            # 2. Build MySQL connection engine with robust connection pooling
            engine = create_engine(
                CONFIG.database_url,
                pool_size=10,
                max_overflow=20,
                pool_recycle=3600,
                pool_pre_ping=True,
                echo=False,
                connect_args={"connect_timeout": 2},
            )
            # Test connection
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info(f"🐬 [Database] Successfully connected to MySQL server: {CONFIG.mysql_host}:{CONFIG.mysql_port}/{CONFIG.mysql_database}")
        except Exception as e:
            logger.warning(
                f"⚠️ [Database] MySQL connection failed ({e}). Seamlessly falling back to local SQLite at {DATABASE_PATH}"
            )
            engine = create_engine(
                f"sqlite:///{DATABASE_PATH}",
                connect_args={"check_same_thread": False, "timeout": 30},
                echo=False,
            )
            _configure_sqlite_wal(engine)
    else:
        engine = create_engine(
            f"sqlite:///{DATABASE_PATH}",
            connect_args={"check_same_thread": False, "timeout": 30},
            echo=False,
        )
        _configure_sqlite_wal(engine)
        logger.info(f"🗄️ [Database] Connected to SQLite database with WAL mode: {DATABASE_PATH}")

    SessionLocal = sessionmaker(autocommit=False, autoflush=False, expire_on_commit=False, bind=engine)
    return engine


def _configure_sqlite_wal(db_engine):
    """Enable Write-Ahead Logging (WAL) and fast synchronization for safe concurrent multi-threading."""
    from sqlalchemy import event
    @event.listens_for(db_engine, "connect")
    def _set_sqlite_pragmas(dbapi_connection, connection_record):
        try:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.execute("PRAGMA synchronous=NORMAL;")
            cursor.close()
        except Exception:
            pass


def _ensure_mysql_database_exists():
    """Ensure the target MySQL database exists on the server."""
    pwd_part = f":{CONFIG.mysql_password}" if CONFIG.mysql_password else ""
    server_url = f"mysql+pymysql://{CONFIG.mysql_user}{pwd_part}@{CONFIG.mysql_host}:{CONFIG.mysql_port}/?charset=utf8mb4"
    server_engine = create_engine(server_url, isolation_level="AUTOCOMMIT", connect_args={"connect_timeout": 2})
    with server_engine.connect() as conn:
        conn.execute(
            text(f"CREATE DATABASE IF NOT EXISTS `{CONFIG.mysql_database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
        )
    server_engine.dispose()


def init_db():
    """Initialize database tables on active engine."""
    eng = get_engine()
    Base.metadata.create_all(bind=eng)
    logger.info("✅ [Database] All tables initialized successfully.")


@contextlib.contextmanager
def get_db_session():
    """Context manager for safe SQLAlchemy DB transactions."""
    get_engine()
    db: Session = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
