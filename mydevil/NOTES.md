# Notes

## Przeniesienie hostingu

- zakładamy główne konto ftp w panelu klienta
- dodajemy publiczny klucz ssh:
  - przez klienta ssh w panelu klienta:

    ```bash
    mkdir -p ~/.ssh && chmod 700 ~/.ssh
    nano ~/.ssh/authorized_keys
    ssh-rsa AAAA... twoj_klucz
    Zapisz plik w nano: Ctrl+O, Enter, Ctrl+X
    chmod 600 ~/.ssh/authorized_keys
    ```

  - używając klienta ftp w katalogu głównym konta hostingowego:
    - tworzymy katalog `.ssh`
    - kopiujemy tam plik `authorized_keys`
    - nadajemy uprawnienia `.ssh` — `700`, `authorized_keys` — `600`
- duplikujemy w PUTTY działającą konfigurację poprzedniego konta i zmieniamy dane logowania
- logujemy się przez PUTTY na stare konto i wykonujemy polecenie

  ```bash
  rsync -av /home/LOGIN_STAREGO_KONTA/ LOGIN_NOWEGO_KONTA@sXX.mydevil.net:/home/LOGIN_NOWEGO_KONTA/
  ```

- dodajemy domeny:
  - `bymapleleaf.com`
  - `createdbyjurand.com`
  - `meblo-tek.pl`
  - `ogrodyodpodstaw.pl`
  - `zakaqua.pl`

- dodajemy adresy email:
  - `a.klonowska@bymapleleaf.com`
  - `biuro@meblo-tek.pl`
  - `biuro@zakaqua.pl`
  - `kontakt@ogrodyodpodstaw.pl`
  - `marcin@zakaqua.pl`

- dodajemy zadania CRON:

```bash
Aktywne
Codziennie o północy
0 0 * * *
mkdir -p "$HOME/domains/minecraft.createdbyjurand.com/java/backups/logs" && "$HOME/domains/minecraft.createdbyjurand.com/java/backup_minecraft_world.sh" >> "$HOME/domains/minecraft.createdbyjurand.com/java/backups/logs/world-$(date +%Y%m%d).log" 2>&1
```

```bash
Aktywne
Po restarcie systemu
@reboot
"$HOME/domains/minecraft.createdbyjurand.com/java/restart_minecraft_server.sh" >> "$HOME/domains/minecraft.createdbyjurand.com/java/backups/logs/reboot-$(date +%Y%m%d-%H%M%S).log" 2>&1
```

- rezerwujemy porty:
  - 1024 tcp -
  - 2048 tcp -
  - 4096 tcp -
  - 6380 tcp Redis
  - 8192 tcp -
  - 16384 tcp -
  - 25565 tcp Minecraft server
  - 25575 tcp Minecraft rcon
  - 32768 tcp -
- kasujemy strefy dns oraz strony www na starym hostingu
- zakładamy strefy dns i strony na nowym hostingu
