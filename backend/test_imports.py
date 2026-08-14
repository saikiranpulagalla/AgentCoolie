"""Import and structural smoke tests for the backend package."""

from __future__ import annotations

import importlib
import inspect
import pkgutil


def test_app_imports() -> None:
    from app.main import app

    assert app.routes, "FastAPI application has no registered routes"


def test_every_route_module_imports() -> None:
    import app.routes

    modules = [module.name for module in pkgutil.iter_modules(app.routes.__path__)]
    assert modules, "No route modules were discovered"
    for module_name in modules:
        importlib.import_module(f"app.routes.{module_name}")


def test_core_services_import() -> None:
    from app.services.ai_service import gemini_service
    from app.services.firebase_service import firebase_service
    from app.services.supabase_service import supabase_service

    assert gemini_service is not None
    assert firebase_service is not None
    assert supabase_service is not None


def test_firebase_admin_methods_are_synchronous() -> None:
    from app.services.firebase_service import firebase_service

    for method_name in ("verify_id_token", "get_user", "create_user", "update_user"):
        method = getattr(firebase_service, method_name)
        assert not inspect.iscoroutinefunction(method), f"{method_name} must remain synchronous"


def test_supabase_network_methods_are_async() -> None:
    from app.services.supabase_service import supabase_service

    for method_name in (
        "get_user_by_firebase_id",
        "create_message",
        "get_tasks",
        "reserve_external_operation",
    ):
        method = getattr(supabase_service, method_name)
        assert inspect.iscoroutinefunction(method), f"{method_name} must remain asynchronous"


if __name__ == "__main__":
    checks = (
        test_app_imports,
        test_every_route_module_imports,
        test_core_services_import,
        test_firebase_admin_methods_are_synchronous,
        test_supabase_network_methods_are_async,
    )
    for check in checks:
        check()
    print(f"{len(checks)} backend smoke checks passed")
