package com.stockup.backend.common.security;

import com.stockup.backend.domain.user.entity.User;

public interface CurrentUserService {

    User getCurrentUser();

    String getCurrentUserEmail();
}
