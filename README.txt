GLOFORD UGANDA WEBSITE - HOSTINGER SETUP
1. hPanel > Websites > File Manager > public_html. Upload the CONTENTS of this folder (or the zip, then Extract).
2. hPanel > Emails: create info@gloford.org so the forms (php/contact.php) deliver.
3. hPanel > SSL: enable the free SSL (the .htaccess forces https).
4. Edit content without coding:
   data/site.json        phone, email, address, social links, donation details
   data/programmes.json  the six CoSPA cards
   data/news.json        news posts (add a new block, newest date shows first); put photos in img/
   Page wording: open the .html file in File Manager > Edit.
5. Before launch: fill donation details, confirm photo consent, review privacy.html.
Test locally: run "python3 -m http.server" in this folder (forms need PHP, so test them on Hostinger).

PHOTOS, LOGOS AND TEAM (added)
- Every dashed pink box on the site is a photo space. It shows the file name it expects. Upload a JPG with exactly that name:
  img/staff/ (team photos), img/partners/ (partner logos, PNG), img/gallery/1.jpg to 4.jpg and team-photo.jpg (home and About).
- Names, roles and bios: data/staff.json. Partners and donors: data/partners.json.
- Suggestion box: suggestions.html sends to info@gloford.org through php/contact.php, with an optional anonymous mode and a reference number.

ADMIN MESSAGE INBOX
- Contact-form and suggestion-box messages are stored on the server in php/private/messages.json and remain available in Admin > Messages inbox.
- The inbox requires PHP hosting and a password hash configured before use. Do not remove php/private/.htaccess or expose the private storage directory.
- Create php/admin-config.local.php on the server (do not publish or share it) with:
  <?php
  return ['password_hash' => 'PASTE_HASH_HERE'];
- Generate the hash on the server with:
  php -r "echo password_hash('CHOOSE-A-LONG-UNIQUE-PASSWORD', PASSWORD_DEFAULT), PHP_EOL;"
- Sign into the Messages inbox with the password used to generate the hash. Keep the local config file private and use HTTPS.
- Anonymous suggestions are stored without sender name, email or phone. The inbox can permanently delete messages.
- This inbox cannot run using python -m http.server; use PHP/Hostinger to test form submissions and the authenticated inbox.

GITHUB PAGES TEAM PREVIEW
- The public static preview is deployed from the main branch by .github/workflows/pages.yml.
- It publishes only HTML, CSS, JavaScript, JSON and images. PHP source and private server configuration are deliberately not published.
- GitHub Pages does not run PHP: contact/suggestion submissions and the authenticated messages inbox require PHP hosting and will not work on the preview.
- The project Pages URL is https://emmab211.github.io/GLOFORD-Uganda-New-website/ after Pages is enabled and the first Actions deployment succeeds.
