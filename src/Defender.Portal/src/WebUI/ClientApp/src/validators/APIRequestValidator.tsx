const APIRequestValidator = {
  ValidateCreateUserRequest: async (utils, requst) => {
    if (!requst.email) {
      utils.e("EmptyEmail");
      return false;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requst.email)) {
      utils.e("InvalidEmail");
      return false;
    }

    if (!requst.nickname) {
      utils.e("EmptyNickname");
      return false;
    }

    if (!requst.password) {
      utils.e("EmptyPassword");
      return false;
    }

    return true;
  },
};

export default APIRequestValidator;
