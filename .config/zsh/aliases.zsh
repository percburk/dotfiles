# re-source zsh config into the current terminal session
alias sourcezsh="source $ZDOTDIR/.zshrc"

# edit config files
alias zshconfig="nvim $ZDOTDIR/.zshrc"
alias ghosttyconfig="nvim $XDG_CONFIG_HOME/ghostty/config"

# yazi: resolve shortcuts with zoxide and replace cwd while traversing directories
function y() {
  local target tmp cwd exit_code
  if (( $# )) && [[ "$1" != -* && ! -d "$1" ]]; then
    target="$(zoxide query -- "$1")" || return $?
    set -- "$target" "${@:2}"
  fi

  tmp="$(mktemp -t "yazi-cwd.XXXXXX")" || return $?
  command yazi "$@" --cwd-file="$tmp"
  exit_code=$?
  IFS= read -r -d '' cwd < "$tmp"
  [ "$cwd" != "$PWD" ] && [ -d "$cwd" ] && builtin cd -- "$cwd"
  rm -f -- "$tmp"
  return "$exit_code"
}

# hunk: review everything on this branch (commits + uncommitted) vs. origin's default branch, like a PR
function hch() {
  local ref base
  for ref in origin/HEAD origin/main origin/master; do
    git rev-parse -q --verify "$ref^{commit}" >/dev/null && break
    ref=
  done

  [[ -n $ref ]] || { echo "hch: no origin/HEAD, origin/main or origin/master" >&2; return 1; }
  base="$(git merge-base "$ref" HEAD)" || return $?
  hunk diff "$base" "$@"
}


# app aliases
alias chrome="open -a 'Google Chrome'"
alias spotify="open -a Spotify"
# slack CLI needs this
# alias slack="open -a Slack"
alias postico="open -a Postico"
alias sourcetree="open -a Sourcetree"
alias helium="open -a Helium"

# git aliases
alias gs="git status"
alias ga="git add ."
alias gp="git push origin"
alias gc="git commit -m"
alias gpl="git pull origin"
alias gch="git checkout"
alias gb="git branch"
alias gsh="git stash"

# postgres aliases
alias startp="brew services start postgresql@14"
alias stopp="brew services stop postgresql@14"

# eza aliases
alias ls="eza -a1 --icons"
alias la="eza -la --icons --git"
alias lsa="eza -la --icons --git"
alias tree="eza --tree --icons"

# better cat
alias cat="bat"
# reuse ls completions for eza
compdef eza=ls

# cli aliases
alias lg="lazygit"
alias cx="codex"
alias cc="claude"
alias ag="agent"
alias piu="pi update && pi update --extensions"

# dotfiles bare repo aliases
alias cfg="/opt/homebrew/bin/git --git-dir=$HOME/.cfg/ --work-tree=$HOME"
alias cfglg="lazygit --git-dir=$HOME/.cfg --work-tree=$HOME"
