import Swal from 'sweetalert2';

const base = {
  buttonsStyling: false,
  customClass: {
    popup: 'aura-swal',
    title: 'aura-swal__title',
    htmlContainer: 'aura-swal__text',
    confirmButton: 'aura-swal__confirm',
    cancelButton: 'aura-swal__cancel',
    actions: 'aura-swal__actions',
    icon: 'aura-swal__icon',
  },
};

const fire = (icon, title, options = {}) =>
  Swal.fire({
    ...base,
    icon,
    title,
    showConfirmButton: true,
    confirmButtonText: 'OK',
    timer: options.timer ?? 2800,
    timerProgressBar: true,
    ...options,
  });

/** Drop-in replacement for react-toastify — uses SweetAlert2 */
export const toast = {
  success: (title, options) => fire('success', title, options),
  error: (title, options) =>
    fire('error', title, { timer: options?.timer ?? 4000, ...options }),
  info: (title, options) => fire('info', title, options),
  warning: (title, options) => fire('warning', title, options),
};

export default toast;
