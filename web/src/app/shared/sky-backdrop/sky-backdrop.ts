import { Component } from '@angular/core';

/**
 * The backdrop of the sign-in pages (Log In, Forgot Password, Set New Password): a photo of a
 * Philippine island with an aircraft (at night in the dark theme), the welcome text at the bottom left and the projected card
 * on the right. On narrow screens the card goes below the welcome text. It fills the space between the header and the footer (styles-menu.css).
 */
@Component({
  selector: 'app-sky-backdrop',
  standalone: true,
  templateUrl: './sky-backdrop.html',
  styleUrl: './sky-backdrop.css',
})
export class SkyBackdropComponent {}
