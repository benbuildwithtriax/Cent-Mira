"""Consistent JSON envelopes and centralised error handling.

Success:  {"data": ..., "meta": {...}}
Failure:  {"error": {"code": "...", "message": "...", "fields": {...}}}
"""
from flask import current_app, jsonify, request
from werkzeug.exceptions import HTTPException

from app.extensions import db


class ApiError(Exception):
    def __init__(self, status, code, message, fields=None, extra=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.fields = fields
        self.extra = extra


def ok(data=None, status=200, meta=None, message=None):
    body = {"data": data}
    if meta is not None:
        body["meta"] = meta
    if message:
        body["message"] = message
    return jsonify(body), status


def error_response(status, code, message, fields=None, extra=None):
    err = {"code": code, "message": message}
    if fields:
        err["fields"] = fields
    if extra:
        err.update(extra)
    return jsonify({"error": err}), status


def json_body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError(400, "invalid_json", "Request body must be a JSON object.")
    return data


def page_args(default_per_page=24, max_per_page=100):
    try:
        page = max(1, int(request.args.get("page", 1)))
        per_page = int(request.args.get("per_page", default_per_page))
    except ValueError:
        raise ApiError(400, "validation_error", "page and per_page must be integers.")
    return page, max(1, min(per_page, max_per_page))


def paginate(query, serializer, default_per_page=24, max_per_page=100):
    page, per_page = page_args(default_per_page, max_per_page)
    total = query.order_by(None).count()
    items = query.limit(per_page).offset((page - 1) * per_page).all()
    meta = {
        "page": page,
        "per_page": per_page,
        "total": total,
        "pages": max(1, -(-total // per_page)),
    }
    return [serializer(i) for i in items], meta


def register_error_handlers(app):
    @app.errorhandler(ApiError)
    def handle_api_error(err):
        db.session.rollback()
        return error_response(err.status, err.code, err.message, err.fields, err.extra)

    @app.errorhandler(HTTPException)
    def handle_http_error(err):
        if not request.path.startswith("/api/"):
            return err
        codes = {404: "not_found", 405: "method_not_allowed", 413: "payload_too_large", 429: "rate_limited"}
        message = err.description
        if err.code == 429:
            message = "Too many requests. Please wait a moment and try again."
        return error_response(err.code, codes.get(err.code, "http_error"), message)

    @app.errorhandler(Exception)
    def handle_unexpected(err):
        db.session.rollback()
        current_app.logger.exception("Unhandled error on %s %s", request.method, request.path)
        if not request.path.startswith("/api/"):
            return "Something went wrong.", 500
        # Never leak internals to clients.
        return error_response(500, "server_error", "Something went wrong on our side. Please try again.")
