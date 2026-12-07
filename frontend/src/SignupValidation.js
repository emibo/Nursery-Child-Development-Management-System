function Validation(values) {
    let error = {}
    const email_pattern = /^[^\s@]+@[^@\s]+\.[^\s@]+$/
    const password_pattern = /^[a-zA-Z0-9]{6,}$/

    if(!values.name.trim()) {
        error.name = "Name should not be empty"
    }
    else {
        error.name = ""
    }

    if(!values.email.trim()) {
        error.email = "Email should not be empty"
    }
    else if(!email_pattern.test(values.email.trim())) {
        error.email = "Email didn't match"
    }else {
        error.email = ""
    }

    if(!values.password) {
        error.password = "password should not be empty"
    }
    else if(!password_pattern.test(values.password)) {
        error.password = "Password didn't match"
    }else {
        error.password = ""
    }
    return error;
}

export default Validation
