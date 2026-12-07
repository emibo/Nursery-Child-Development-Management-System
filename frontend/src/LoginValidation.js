function Validation(values) {
    let error = {}

    if(!values.identifier.trim()) {
        error.identifier = "Email or username should not be empty"
    }else {
        error.identifier = ""
    }

    if(!values.password) {
        error.password = "password should not be empty"
    }else {
        error.password = ""
    }
    return error;
}

export default Validation
