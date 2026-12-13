const path = require('path');

module.exports = {
    toLocalPath(filePath) {
        return filePath.split(path.posix.sep).join(path.sep);
    },
    toPosixPath(filePath) {
        return filePath.split(path.sep).join(path.posix.sep);
    },
    // True when filePath is below directory. False for directory itself, for
    // paths above it and for paths on another drive.
    isInsideDirectory(filePath, directory) {
        const relativePath = path.relative(directory, filePath);
        return relativePath !== ''
            && relativePath !== '..'
            && !relativePath.startsWith(`..${path.sep}`)
            && !path.isAbsolute(relativePath);
    },
};
