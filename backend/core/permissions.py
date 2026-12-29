"""
core/permissions.py
===================
Custom DRF permission classes for role-based access control.
"""

from rest_framework.permissions import BasePermission, IsAuthenticated, SAFE_METHODS


class IsAdminRole(BasePermission):
    """
    Allows access only to users with role = ADMIN.
    """

    message = "You must be an Admin to perform this action."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "ADMIN"
        )


class IsCustomerRole(BasePermission):
    
    """
    Allows access only to users with role = CUSTOMER.
    """

    message = "You must be a Customer to perform this action."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "CUSTOMER"
        )


class IsAdminOrReadOnly(BasePermission):
    """
    Admins get full access.
    Authenticated Customers get read-only (GET, HEAD, OPTIONS).
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method in SAFE_METHODS:
            return True
        return request.user.role == "ADMIN"


class IsOwnerOrAdmin(BasePermission):
    """
    Object-level permission.
    Customers can only access their own objects.
    Admins can access any object.
    """

    message = "You do not have permission to access this resource."

    def has_object_permission(self, request, view, obj):
        if request.user.role == "ADMIN":
            return True
        # For Order: check customer field
        if hasattr(obj, "customer"):
            return obj.customer == request.user
        # For CustomerProfile: check user field
        if hasattr(obj, "user"):
            return obj.user == request.user
        return False
