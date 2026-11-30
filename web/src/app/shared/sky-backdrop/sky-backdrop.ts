import { Component } from '@angular/core';

/**
 * The backdrop of the sign-in pages (Log In, Forgot Password, Set New Password): a Philippine sky with sea, island and
 * aircraft (a night sky in the dark theme), the welcome text on the left and the projected card on the right. On narrow
 * screens the card goes below the welcome text. It fills the space between the header and the footer (styles-menu.css).
 */
@Component({
  selector: 'app-sky-backdrop',
  standalone: true,
  templateUrl: './sky-backdrop.html',
  styleUrl: './sky-backdrop.css',
})
export class SkyBackdropComponent {}
