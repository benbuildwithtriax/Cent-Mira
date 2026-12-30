"""Variant-level inventory.

Every movement is a single conditional UPDATE, so the database itself refuses to
oversell: two concurrent buyers of the last unit cannot both succeed, on SQLite or
PostgreSQL, without explicit row locks. Each movement is appended to the ledger.

    available = stock_on_hand - stock_reserved

    reserve      reserved += n            (order placed, awaiting payment)
    release      reserved -= n            (unpaid order cancelled / expired)
    commit_sale  on_hand -= n, reserved -= n   (payment verified)
    restock      on_hand += n             (paid order cancelled / returned)
    adjust       on_hand += delta         (manual correction by an admin)
"""
from sqlalchemy import update

from app.extensions import db
from app.models import InventoryTransaction, ProductVariant
from app.utils.api import ApiError

V = ProductVariant


def _apply(variant, conditions, values):
    result = db.session.execute(
        update(V).where(V.id == variant.id, *conditions).values(**values).execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        return False
    db.session.refresh(variant)
    return True


def _log(variant, type_, on_hand_delta=0, reserved_delta=0, order=None, user=None, note=None):
    db.session.add(
        InventoryTransaction(
            variant_id=variant.id,
            type=type_,
            on_hand_delta=on_hand_delta,
            reserved_delta=reserved_delta,
            on_hand_after=variant.stock_on_hand,
            reserved_after=variant.stock_reserved,
            order_id=order.id if order else None,
            user_id=user.id if user else None,
            note=note,
        )
    )


def reserve(variant, quantity, order=None):
    done = _apply(
        variant,
        [V.is_active.is_(True), V.stock_on_hand - V.stock_reserved >= quantity],
        {"stock_reserved": V.stock_reserved + quantity},
    )
    if done:
        _log(variant, "reserve", reserved_delta=quantity, order=order)
    return done


def release(variant, quantity, order=None, note=None):
    done = _apply(variant, [V.stock_reserved >= quantity], {"stock_reserved": V.stock_reserved - quantity})
    if done:
        _log(variant, "release", reserved_delta=-quantity, order=order, note=note)
    return done


def commit_sale(variant, quantity, order=None):
    done = _apply(
        variant,
        [V.stock_reserved >= quantity, V.stock_on_hand >= quantity],
        {"stock_reserved": V.stock_reserved - quantity, "stock_on_hand": V.stock_on_hand - quantity},
    )
    if done:
        _log(variant, "sale", on_hand_delta=-quantity, reserved_delta=-quantity, order=order)
    return done


def restock(variant, quantity, order=None, user=None, note=None):
    _apply(variant, [], {"stock_on_hand": V.stock_on_hand + quantity})
    _log(variant, "restock", on_hand_delta=quantity, order=order, user=user, note=note)


def adjust(variant, delta, user=None, note=None, type_="adjustment"):
    """Manual stock correction. On-hand can never drop below what is reserved for open orders."""
    if delta == 0:
        return
    done = _apply(variant, [V.stock_on_hand + delta >= V.stock_reserved], {"stock_on_hand": V.stock_on_hand + delta})
    if not done:
        raise ApiError(
            409,
            "stock_conflict",
            f"Cannot reduce stock below the {variant.stock_reserved} unit(s) reserved for open orders.",
        )
    _log(variant, type_, on_hand_delta=delta, user=user, note=note)
