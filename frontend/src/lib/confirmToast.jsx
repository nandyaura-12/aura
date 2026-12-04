import Swal from 'sweetalert2';

/**
 * SweetAlert confirm — resolves true when confirmed, false otherwise.
 */
export const confirmToast = (message, { confirmLabel = 'Delete' } = {}) =>
  Swal.fire({
    icon: 'warning',
    title: message,
    showCancelButton: true,
    focusCancel: true,
    confirmButtonText: confirmLabel,
    cancelButtonText: 'Cancel',
    reverseButtons: true,
    buttonsStyling: false,
    customClass: {
      popup: 'aura-swal',
      title: 'aura-swal__title',
      htmlContainer: 'aura-swal__text',
      confirmButton: 'aura-swal__confirm aura-swal__confirm--danger',
      cancelButton: 'aura-swal__cancel',
      actions: 'aura-swal__actions',
      icon: 'aura-swal__icon',
    },
  }).then((result) => Boolean(result.isConfirmed));
