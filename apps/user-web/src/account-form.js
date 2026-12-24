// @ts-check
// 아이디와 비밀번호를 적는 칸입니다. 시작 화면과 내 정보에서 함께 씁니다.
// 글은 국문으로 적고, 다른 언어는 app.js가 화면을 지켜보다가 바꿉니다.

// 아이디와 비밀번호의 규칙입니다. 서버(domain/auth/passwords.py)와 같습니다.
const LOGIN_ID = /^[a-z][a-z0-9_.-]{3,19}$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 64;

const ID_RULE = "아이디는 영문으로 시작하고 영문과 숫자로 4~20자까지 쓸 수 있어요.";
const PASSWORD_RULE = "비밀번호는 8자 이상으로 정해 주세요. 아이디와 같으면 안 돼요.";

// 서버가 돌려준 까닭마다 보여 줄 말입니다.
const FAILURES = {
  invalid_credentials: "아이디나 비밀번호가 맞지 않아요.",
  too_many_attempts: "여러 번 시도해서 잠시 막았어요. 15분 뒤에 다시 눌러 주세요.",
  id_taken: "이미 쓰고 있는 아이디예요. 다른 아이디를 적어 주세요.",
  invalid_id: ID_RULE,
  invalid_password: PASSWORD_RULE,
  already_member: "이미 아이디가 있는 계정이에요.",
  not_available: "이 계정에는 아이디를 만들 수 없어요.",
};

/**
 * 입력: 적은 값과 가입인지 여부.
 * 출력: 고쳐야 할 점을 알리는 말. 보내도 되면 빈 문자열.
 * 역할: 서버에 보내기 전에 바로 알 수 있는 실수를 알린다. 로그인할 때는 빈칸만 본다.
 * 호출 예시: getAccountInputProblem({ loginId: "daejeon01", password: "...", again: "..." }, true)
 */
export function getAccountInputProblem({ loginId, password, again }, isSignup) {
  const id = loginId.trim().toLowerCase();
  if (!id || !password) {
    return "아이디와 비밀번호를 모두 적어 주세요.";
  }
  if (!isSignup) {
    return "";
  }
  if (!LOGIN_ID.test(id)) {
    return ID_RULE;
  }
  const letters = Array.from(password);
  if (letters.length < PASSWORD_MIN || letters.length > PASSWORD_MAX || new Set(letters).size < 2 || password.toLowerCase() === id) {
    return PASSWORD_RULE;
  }
  return password === again ? "" : "비밀번호 두 칸이 서로 달라요.";
}

/**
 * 입력: 서버가 돌려준 까닭.
 * 출력: 화면에 보일 말.
 * 역할: 모르는 까닭이나 끊긴 연결에도 다음에 할 일을 알린다.
 * 호출 예시: getAccountFailureText("id_taken")
 */
export function getAccountFailureText(reason) {
  return FAILURES[reason] || "연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.";
}

/**
 * 입력: access token.
 * 출력: 로그인한 방법. 읽을 수 없으면 빈 문자열.
 * 역할: 로그인이 풀렸을 때 쓰던 방법의 화면을 먼저 보여 주게 한다.
 * 호출 예시: getTokenProvider(token) === "password"
 */
export function getTokenProvider(token) {
  try {
    const body = String(token || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return String(JSON.parse(atob(body)).provider || "");
  } catch (error) {
    return "";
  }
}

/**
 * 입력: 칸의 id 앞부분, 가입 칸으로 시작할지, 보낼 때 부를 함수.
 * 출력: 폼 요소와, 로그인·가입을 바꾸거나 비우는 함수.
 * 역할: 비밀번호 관리 앱이 알아보는 아이디와 비밀번호 칸을 만든다. onSubmit이 돌려준 말은 단추 위에 보여 준다.
 * 호출 예시: createAccountForm({ idPrefix: "login", isSignup: false, onSubmit: async (values) => "" })
 */
export function createAccountForm({ idPrefix, isSignup, onSubmit }) {
  let isSigningUp = isSignup;
  const form = document.createElement("form");
  form.className = "account-form";
  form.noValidate = true;

  /** 이름표와 입력 칸을 한 묶음으로 만듭니다. */
  const createField = (name, label, type) => {
    const box = document.createElement("div");
    box.className = "account-form__field";
    const title = document.createElement("label");
    const input = document.createElement("input");
    input.id = `${idPrefix}-${name}`;
    input.type = type;
    input.autocapitalize = "none";
    input.spellcheck = false;
    input.maxLength = type === "password" ? PASSWORD_MAX : 40;
    title.htmlFor = input.id;
    title.textContent = label;
    box.append(title, input);
    return { box, input };
  };
  /** 칸 아래의 규칙 안내입니다. */
  const addRule = ({ box, input }, text) => {
    const rule = document.createElement("p");
    rule.className = "data-note";
    rule.id = `${input.id}-rule`;
    rule.textContent = text;
    box.append(rule);
    return rule;
  };

  const loginId = createField("id", "아이디", "text");
  loginId.input.autocomplete = "username";
  const idRule = addRule(loginId, "영문으로 시작하고 영문과 숫자로 4~20자");
  const password = createField("password", "비밀번호", "password");
  const passwordRule = addRule(password, "8자 이상");
  const again = createField("password-again", "비밀번호 한 번 더", "password");
  again.input.autocomplete = "new-password";

  const show = document.createElement("label");
  show.className = "account-form__show";
  const showInput = document.createElement("input");
  showInput.type = "checkbox";
  const showText = document.createElement("span");
  showText.textContent = "비밀번호 보기";
  show.append(showInput, showText);
  const showPasswords = (isShown) => {
    showInput.checked = isShown;
    [password.input, again.input].forEach((input) => { input.type = isShown ? "text" : "password"; });
  };
  showInput.addEventListener("change", () => showPasswords(showInput.checked));

  const lostNote = document.createElement("p");
  lostNote.className = "data-note";
  lostNote.textContent = "이메일을 받지 않아서 비밀번호를 잊으면 다시 찾을 수 없어요. 꼭 기억해 주세요.";
  const status = document.createElement("p");
  status.className = "account-form__message";
  status.setAttribute("role", "alert");
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.id = `${idPrefix}-submit`;
  submit.className = "primary-action";
  // 누르는 순간 입력 칸의 초점이 풀리면 숨어 있던 아래 메뉴가 올라와 단추를 가립니다. 초점을 그대로 두어 누른 것이 전해지게 합니다.
  submit.addEventListener("mousedown", (event) => event.preventDefault());

  form.append(loginId.box, password.box, again.box, show, lostNote, status, submit);

  const setSignup = (isOn) => {
    isSigningUp = isOn;
    [idRule, passwordRule, again.box, lostNote].forEach((element) => { element.hidden = !isOn; });
    loginId.input.setAttribute("aria-describedby", isOn ? idRule.id : "");
    password.input.setAttribute("aria-describedby", isOn ? passwordRule.id : "");
    password.input.autocomplete = isOn ? "new-password" : "current-password";
    submit.textContent = isOn ? "아이디 만들기" : "로그인";
    status.textContent = "";
  };
  const clear = () => {
    [loginId, password, again].forEach(({ input }) => { input.value = ""; });
    status.textContent = "";
    showPasswords(false);
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) {
      return;
    }
    const values = { loginId: loginId.input.value, password: password.input.value, again: again.input.value };
    const problem = getAccountInputProblem(values, isSigningUp);
    status.textContent = problem;
    if (problem) {
      return;
    }
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    try {
      status.textContent = await onSubmit({ loginId: values.loginId, password: values.password });
    } finally {
      submit.disabled = false;
      submit.setAttribute("aria-busy", "false");
    }
  });

  setSignup(isSignup);
  return { form, setSignup, clear };
}
