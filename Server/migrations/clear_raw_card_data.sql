-- H1: Remove plaintext stored credit/debit card numbers and CVVs.
-- Run manually against staging/production databases after taking a verified backup.
-- Note: Clinics will use Razorpay Checkout / tokenization instead of raw card persistence.

UPDATE clinics
SET card_number = NULL,
    card_cvv = NULL
WHERE card_number IS NOT NULL
   OR card_cvv IS NOT NULL;
