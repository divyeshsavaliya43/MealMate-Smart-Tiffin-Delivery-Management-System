import logging
from decimal import Decimal
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from .models import User, CustomerProfile, Order, PaymentHistory, DailyMenu

class TiffinSystemTests(APITestCase):

    def setUp(self):
        # Create test users
        self.admin = User.objects.create_user(
            username="admin_user",
            password="adminpassword",
            role=User.Role.ADMIN
        )
        self.customer = User.objects.create_user(
            username="customer_user",
            password="customerpassword",
            role=User.Role.CUSTOMER
        )
        self.profile = self.customer.customer_profile

        # Create daily menu for today so order pricing is auto-resolved
        self.today = timezone.localdate()
        self.menu = DailyMenu.objects.create(
            date=self.today,
            meal_type=DailyMenu.MealType.MORNING,
            price=Decimal("150.00"),
            extra_roti_price=Decimal("10.00")
        )

    def test_customer_profile_auto_creation(self):
        """Verify profile auto-creation for customer role."""
        new_cust = User.objects.create_user(
            username="new_cust",
            password="pass",
            role=User.Role.CUSTOMER
        )
        self.assertIsNotNone(new_cust.customer_profile)
        self.assertEqual(new_cust.customer_profile.total_debit, Decimal("0.00"))

    def test_order_creation_increases_debit(self):
        """Verify that placing a REACHED order automatically recalculates and increases the customer's total debit."""
        order = Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=2,
            extra_roti_qty=4,
            status=Order.Status.REACHED
        )
        
        # Order Cost = (150 * 2) + (10 * 4) = 300 + 40 = 340
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("340.00"))

    def test_only_reached_orders_increase_debit(self):
        """Verify that PENDING or DISPATCHED orders do not increase debit, only REACHED orders do."""
        order = Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=1,
            extra_roti_qty=0,
            status=Order.Status.PENDING
        )
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("0.00"))

        order.status = Order.Status.DISPATCHED
        order.save()
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("0.00"))

        order.status = Order.Status.REACHED
        order.save()
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("150.00"))

    def test_order_deletion_reduces_debit(self):
        """Verify that deleting (cancelling) a REACHED order reduces the total debit."""
        order = Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=1,
            extra_roti_qty=0,
            status=Order.Status.REACHED
        )
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("150.00"))

        # Cancel/delete order
        order.delete()
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("0.00"))

    def test_partial_payment(self):
        """Verify partial payment recording, validation, and debit updates."""
        # Create debit first via reached order
        Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=2,
            extra_roti_qty=0,
            status=Order.Status.REACHED
        )
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("300.00"))

        # Authenticate as admin
        self.client.force_authenticate(user=self.admin)

        # 1. Try to pay more than current debit (should fail validation)
        url = reverse('customerprofile-partial-payment', kwargs={'pk': self.profile.pk})
        response = self.client.post(url, {'amount': 350.00})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Credit amount cannot exceed total debit", response.data['detail'])

        # 2. Try to pay negative amount (should fail validation)
        response = self.client.post(url, {'amount': -50.00})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Pay correct partial amount (₹100)
        response = self.client.post(url, {'amount': 100.00})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("200.00"))
        
        # Verify payment history record
        payment = PaymentHistory.objects.first()
        self.assertEqual(payment.amount, Decimal("100.00"))
        self.assertEqual(payment.remaining_debit, Decimal("200.00"))
        self.assertEqual(payment.payment_type, PaymentHistory.PaymentType.PARTIAL)
        self.assertEqual(payment.recorded_by, self.admin)

    def test_complete_payment(self):
        """Verify complete payment sets debit to 0, marks orders as paid, and settles payments."""
        # Create debit
        Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=1,
            extra_roti_qty=2,
            status=Order.Status.REACHED
        )
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("170.00"))

        # Authenticate as admin
        self.client.force_authenticate(user=self.admin)

        # Run complete payment
        url = reverse('customerprofile-complete-payment', kwargs={'pk': self.profile.pk})
        response = self.client.post(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("0.00"))

        # Verify all customer orders are marked paid
        self.assertFalse(Order.objects.filter(customer=self.customer, debit_paid=False).exists())

        # Verify all payment histories are settled
        self.assertFalse(PaymentHistory.objects.filter(customer=self.customer, is_settled=False).exists())

        # Verify a COMPLETE payment record is added
        complete_payment = PaymentHistory.objects.filter(payment_type=PaymentHistory.PaymentType.COMPLETE).first()
        self.assertEqual(complete_payment.amount, Decimal("170.00"))
        self.assertTrue(complete_payment.is_settled)

    def test_reminder_flow(self):
        """Verify reminder creation, display, and dismissal."""
        # 1. Placing order to have debit > 0
        Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=1,
            extra_roti_qty=0,
            status=Order.Status.REACHED
        )
        self.profile.refresh_from_db()

        # Admin sends payment reminder
        self.client.force_authenticate(user=self.admin)
        url_reminder = reverse('customerprofile-send-reminder', kwargs={'pk': self.profile.pk})
        response = self.client.post(url_reminder)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        # Authenticate as Customer
        self.client.force_authenticate(user=self.customer)

        # 2. Fetch active reminder
        url_active = reverse('customerprofile-active-reminder')
        response = self.client.get(url_active)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['amount'], 150.0)
        reminder_id = response.data['id']

        # 3. Dismiss reminder
        url_dismiss = reverse('customerprofile-dismiss-reminder')
        response = self.client.post(url_dismiss, {'reminder_id': reminder_id})
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        # 4. Fetch active reminder again (should be None/empty since it's dismissed)
        response = self.client.get(url_active)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.data)

    def test_revert_partial_payment(self):
        """Verify that reverting a partial payment deletes the record and restores customer debit."""
        # Create debit of ₹150 via reached order
        Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=1,
            extra_roti_qty=0,
            status=Order.Status.REACHED
        )
        self.profile.refresh_from_db()
        
        # Admin records partial payment of ₹50
        self.client.force_authenticate(user=self.admin)
        url_pay = reverse('customerprofile-partial-payment', kwargs={'pk': self.profile.pk})
        response = self.client.post(url_pay, {'amount': 50.00})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("100.00"))
        
        payment = PaymentHistory.objects.first()
        self.assertEqual(payment.amount, Decimal("50.00"))
        
        # Revert the partial payment
        url_revert = reverse('customerprofile-revert-payment', kwargs={'pk': self.profile.pk})
        response = self.client.post(url_revert, {'payment_id': payment.id})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Verify payment is deleted and debit is restored back to ₹150
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("150.00"))
        self.assertFalse(PaymentHistory.objects.filter(id=payment.id).exists())

    def test_revert_complete_payment(self):
        """Verify that reverting a complete payment deletes the record, restores orders as unpaid, and restores debit."""
        # Create debit of ₹150 via reached order
        order = Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=1,
            extra_roti_qty=0,
            status=Order.Status.REACHED
        )
        self.profile.refresh_from_db()
        
        self.client.force_authenticate(user=self.admin)
        
        # Complete the payment
        url_complete = reverse('customerprofile-complete-payment', kwargs={'pk': self.profile.pk})
        response = self.client.post(url_complete)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("0.00"))
        
        # Ensure order is marked paid
        order.refresh_from_db()
        self.assertTrue(order.debit_paid)
        self.assertIsNotNone(order.cleared_by)
        
        complete_payment_id = order.cleared_by.id
        
        # Revert the complete payment
        url_revert = reverse('customerprofile-revert-payment', kwargs={'pk': self.profile.pk})
        response = self.client.post(url_revert, {'payment_id': complete_payment_id})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Verify complete payment record is deleted
        self.assertFalse(PaymentHistory.objects.filter(id=complete_payment_id).exists())
        
        # Verify order is marked unpaid again
        order.refresh_from_db()
        self.assertFalse(order.debit_paid)
        self.assertIsNone(order.cleared_by)
        
        # Verify customer profile total debit is restored back to ₹150
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.total_debit, Decimal("150.00"))

    def test_customer_cannot_mark_pending_order_reached(self):
        """Verify customer cannot mark a PENDING order as reached; only DISPATCHED orders can be marked reached."""
        order = Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=1,
            extra_roti_qty=0,
            status=Order.Status.PENDING
        )
        
        self.client.force_authenticate(user=self.customer)
        url = reverse('order-mark-reached', kwargs={'pk': order.pk})
        
        # 1. Try to mark PENDING as reached (should fail)
        response = self.client.patch(url)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("is not yet dispatched", response.data['detail'])

        # 2. Change status to DISPATCHED
        order.status = Order.Status.DISPATCHED
        order.save()

        # 3. Try to mark DISPATCHED as reached (should succeed)
        response = self.client.patch(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        order.refresh_from_db()
        self.assertEqual(order.status, Order.Status.REACHED)

    def test_new_customer_without_room_can_place_order(self):
        """Verify that a customer without a room assigned can place tiffin orders."""
        new_customer = User.objects.create_user('new_cust', 'new@example.com', 'password')
        self.client.force_authenticate(user=new_customer)
        
        url = reverse('order-list')
        response = self.client.post(url, {
            'meal_type': Order.MealType.MORNING,
            'quantity': 1,
            'extra_roti_qty': 0
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_can_place_multiple_orders_same_day(self):
        """Verify that a customer can place multiple orders for the same day and slot."""
        self.client.force_authenticate(user=self.customer)
        url = reverse('order-list')
        
        # 1. Place first order (should succeed)
        response1 = self.client.post(url, {
            'meal_type': Order.MealType.MORNING,
            'quantity': 1,
            'extra_roti_qty': 0
        })
        self.assertEqual(response1.status_code, status.HTTP_201_CREATED)

        # 2. Place second order for the same morning slot (should also succeed)
        response2 = self.client.post(url, {
            'meal_type': Order.MealType.MORNING,
            'quantity': 2,
            'extra_roti_qty': 1
        })
        self.assertEqual(response2.status_code, status.HTTP_201_CREATED)

    def test_delivery_otp_generation_and_verification(self):
        """Verify that 6-digit OTP is auto-generated and admin can verify it to transition status to REACHED."""
        order = Order.objects.create(
            customer=self.customer,
            date=self.today,
            meal_type=Order.MealType.MORNING,
            quantity=1,
            extra_roti_qty=0,
            status=Order.Status.DISPATCHED
        )
        self.assertIsNotNone(order.delivery_otp)
        self.assertEqual(len(order.delivery_otp), 6)

        # Admin authenticates
        self.client.force_authenticate(user=self.admin)
        url = reverse('order-verify-otp', kwargs={'pk': order.pk})

        # 1. Incorrect OTP (should fail with 400)
        res_fail = self.client.post(url, {'otp': '000000'})
        self.assertEqual(res_fail.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Invalid OTP", res_fail.data['detail'])

        # 2. Correct OTP (should succeed with 200)
        res_ok = self.client.post(url, {'otp': order.delivery_otp})
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, Order.Status.REACHED)

    def test_referral_system_and_50_percent_discount(self):
        """Verify registration with referral code and 50% discount on first order."""
        # 1. Existing customer has a referral code
        referrer_profile = self.customer.customer_profile
        if not referrer_profile.referral_code:
            referrer_profile.save()
            referrer_profile.refresh_from_db()
        ref_code = referrer_profile.referral_code
        self.assertTrue(ref_code.startswith("MM"))

        # 2. New user registers with referrer's referral code
        url_reg = reverse('register')
        reg_resp = self.client.post(url_reg, {
            'username': 'referred_user',
            'email': 'referred@example.com',
            'first_name': 'Referred',
            'last_name': 'User',
            'password': 'ComplexPass2026!',
            'password2': 'ComplexPass2026!',
            'phone': '9876543210',
            'address': '123 Main St',
            'referral_code': ref_code
        })
        self.assertEqual(reg_resp.status_code, status.HTTP_201_CREATED, reg_resp.data)

        referred_user = User.objects.get(username='referred_user')
        referred_profile = referred_user.customer_profile
        self.assertEqual(referred_profile.referred_by, self.customer)
        self.assertFalse(referred_profile.has_used_referral_discount)

        # Referrer should NOT have received credit yet (credits should be 0)
        referrer_profile.refresh_from_db()
        self.assertEqual(referrer_profile.referral_discount_credits, 0)

        # 3. Referred user (Y) places first order -> pays normal full price (150.00)
        self.client.force_authenticate(user=referred_user)
        url_order = reverse('order-list')
        order_resp = self.client.post(url_order, {
            'meal_type': Order.MealType.MORNING,
            'quantity': 1,
            'extra_roti_qty': 0
        })
        self.assertEqual(order_resp.status_code, status.HTTP_201_CREATED)
        order_id = order_resp.data['id']
        created_order = Order.objects.get(id=order_id)
        self.assertEqual(created_order.price_charged, Decimal('150.00'))
        self.assertFalse(created_order.is_referral_discount_applied)

        referred_profile.refresh_from_db()
        self.assertTrue(referred_profile.has_used_referral_discount)

        # NOW Referrer (X) should have gained 1 referral discount credit after Y's 1st order!
        referrer_profile.refresh_from_db()
        self.assertEqual(referrer_profile.referral_discount_credits, 1)

        # 4. Referrer (X) places order -> redeems 1 credit -> gets 50% discount (base price 150 -> 75)
        self.client.force_authenticate(user=self.customer)
        ref_order_resp = self.client.post(url_order, {
            'meal_type': Order.MealType.MORNING,
            'quantity': 1,
            'extra_roti_qty': 0
        })
        self.assertEqual(ref_order_resp.status_code, status.HTTP_201_CREATED)
        ref_order = Order.objects.get(id=ref_order_resp.data['id'])
        self.assertEqual(ref_order.price_charged, Decimal('75.00'))
        self.assertTrue(ref_order.is_referral_discount_applied)

        referrer_profile.refresh_from_db()
        self.assertEqual(referrer_profile.referral_discount_credits, 0)

    def test_admin_chat_message_generates_customer_notification(self):
        """
        Verify that when an admin sends a chat message to a customer,
        a Notification object is created with recipient=customer, category='CHAT', link_tab='chat'.
        """
        from core.models import ChatMessage, Notification
        chat_msg = ChatMessage.objects.create(
            sender=self.admin,
            receiver=self.customer,
            message_text="Hello, your special request order has been approved!"
        )

        notif = Notification.objects.filter(recipient=self.customer, category="CHAT").first()
        self.assertIsNotNone(notif)
        self.assertEqual(notif.recipient, self.customer)
        self.assertEqual(notif.category, "CHAT")
        self.assertEqual(notif.link_tab, "chat")
        self.assertIn("Hello, your special request order", notif.message)

    def test_order_dispatched_and_delivered_email_notifications(self):
        """
        Verify that transitioning an order to DISPATCHED and REACHED sends HTML email notifications to customer.
        """
        from django.core import mail
        mail.outbox = []

        self.customer.email = "customer_test@example.com"
        self.customer.save()

        order = Order.objects.create(
            customer=self.customer,
            meal_type=Order.MealType.MORNING,
            date=timezone.localdate(),
            quantity=1,
            price_charged=Decimal("150.00"),
            extra_roti_qty=2,
            extra_roti_price=Decimal("10.00"),
            status=Order.Status.PENDING,
        )

        # 1. Update status to DISPATCHED
        order.status = Order.Status.DISPATCHED
        order.save()

        self.assertGreaterEqual(len(mail.outbox), 1)
        dispatched_email = mail.outbox[-1]
        self.assertIn("Dispatched", dispatched_email.subject)
        self.assertIn(self.customer.email, dispatched_email.to)
        self.assertIn(order.delivery_otp, dispatched_email.body)

        # 2. Update status to REACHED
        mail.outbox = []
        order.status = Order.Status.REACHED
        order.save()

        self.assertGreaterEqual(len(mail.outbox), 1)
        delivered_email = mail.outbox[-1]
        self.assertIn("Delivered", delivered_email.subject)
        self.assertIn(self.customer.email, delivered_email.to)
        self.assertIn("Meal Receipt", delivered_email.subject)
        self.assertIn("170.00", delivered_email.body)  # 150 + 2*10 = 170.00

